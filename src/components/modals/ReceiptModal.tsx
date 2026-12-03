import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  CheckCircle2,
  Download,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { BrandConfig, ReceiptData, ReceiptTemplateConfig } from '../../types/erp';
import { formatDate, formatRupiah, getBrandFallbackLogo } from '../../utils/format';
import {
  disconnectBluetoothPrinter,
  formatReceiptDateParts,
  formatUnitNumber,
  getConnectedPrinterName,
  getDefaultReceiptTemplate,
  isWebBluetoothSupported,
  printReceiptDirectIframe,
  printViaWebBluetooth,
  renderReceiptPngBlob,
  type ReceiptPaperFormat,
} from '../../utils/thermalPrinter';

interface ReceiptModalProps {
  receipt: ReceiptData | null;
  brand: BrandConfig;
  onClose: () => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

const FORMAT_STORAGE_KEY = 'bakeflow_print_format';
const TEMPLATE_STORAGE_KEY = 'bakeflow_receipt_template';

function loadSavedFormat(): ReceiptPaperFormat {
  try {
    const val = localStorage.getItem(FORMAT_STORAGE_KEY);
    if (val === '58mm' || val === '80mm' || val === 'a4') return val;
  } catch {
    // ignore storage errors
  }
  return '80mm';
}

function loadSavedTemplate(brand: BrandConfig): {
  config: ReceiptTemplateConfig;
  isCustomized: boolean;
} {
  const defaults = getDefaultReceiptTemplate(brand);
  try {
    const raw = localStorage.getItem(TEMPLATE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReceiptTemplateConfig>;
      return {
        config: {
          ...defaults,
          ...parsed,
        },
        isCustomized: true,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { config: defaults, isCustomized: false };
}

const SawtoothEdge: React.FC<{ direction: 'top' | 'bottom' }> = ({ direction }) => {
  const teethCount = 24;
  const viewWidth = teethCount * 10;
  const points: string[] = [];

  if (direction === 'top') {
    points.push(`0,6`);
    for (let i = 0; i < teethCount; i += 1) {
      const xStart = i * 10;
      points.push(`${xStart + 5},0`);
      points.push(`${xStart + 10},6`);
    }
  } else {
    points.push(`0,0`);
    for (let i = 0; i < teethCount; i += 1) {
      const xStart = i * 10;
      points.push(`${xStart + 5},6`);
      points.push(`${xStart + 10},0`);
    }
  }

  return (
    <svg
      viewBox={`0 0 ${viewWidth} 6`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="w-full h-1.5 block text-white fill-current shrink-0"
    >
      <polygon points={points.join(' ')} />
    </svg>
  );
};

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  receipt,
  brand,
  onClose,
  onNotify,
}) => {
  const [format, setFormat] = useState<ReceiptPaperFormat>(loadSavedFormat);
  const [showCustomize, setShowCustomize] = useState(false);
  const [templateState, setTemplateState] = useState<{
    config: ReceiptTemplateConfig;
    isCustomized: boolean;
  }>(() => loadSavedTemplate(brand));
  const [isPrintingBt, setIsPrintingBt] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [connectedPrinter, setConnectedPrinter] = useState<string | null>(() =>
    getConnectedPrinterName()
  );

  useEffect(() => {
    if (receipt) {
      setConnectedPrinter(getConnectedPrinterName());
    }
  }, [receipt]);

  useEffect(() => {
    if (!templateState.isCustomized) {
      setTemplateState({
        config: getDefaultReceiptTemplate(brand),
        isCustomized: false,
      });
    }
  }, [brand, templateState.isCustomized]);

  if (!receipt) return null;

  const template = templateState.config;
  const fallbackLogo = getBrandFallbackLogo();
  const logoSrc = brand.logo || fallbackLogo;
  const btSupported = isWebBluetoothSupported();
  const remain =
    receipt.paidAmount !== undefined
      ? Math.max(0, Number(receipt.total) - Number(receipt.paidAmount))
      : 0;
  const { dateStr, timeStr } = formatReceiptDateParts(receipt.date);

  const updateTemplate = (patch: Partial<ReceiptTemplateConfig>) => {
    setTemplateState((prev) => {
      const next = { ...prev.config, ...patch };
      try {
        localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return { config: next, isCustomized: true };
    });
  };

  const resetTemplate = () => {
    const defaults = getDefaultReceiptTemplate(brand);
    try {
      localStorage.removeItem(TEMPLATE_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setTemplateState({ config: defaults, isCustomized: false });
    onNotify('Tampilan faktur dikembalikan ke pengaturan toko.', 'info');
  };

  const handleChangeFormat = (next: ReceiptPaperFormat) => {
    setFormat(next);
    try {
      localStorage.setItem(FORMAT_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const handleDirectPrint = () => {
    printReceiptDirectIframe(receipt, brand, format, logoSrc, template);
  };

  const handleBluetoothPrint = async () => {
    const paperWidth = format === '58mm' ? '58mm' : '80mm';
    setIsPrintingBt(true);
    try {
      const res = await printViaWebBluetooth(receipt, brand, paperWidth, logoSrc, template);
      setConnectedPrinter(res.printerName);
      onNotify(`Faktur terkirim langsung ke ${res.printerName}!`, 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mencetak ke printer Bluetooth.';
      if (!/User cancelled|chooser/i.test(msg)) {
        onNotify(msg, 'error');
      }
    } finally {
      setIsPrintingBt(false);
    }
  };

  const handleDownloadPng = async () => {
    setIsExportingPng(true);
    try {
      const blob = await renderReceiptPngBlob(receipt, brand, format, logoSrc, template);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `faktur-${receipt.id.toLowerCase()}.png`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify(`Gambar faktur ${receipt.id} berhasil diunduh.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan gambar faktur.';
      onNotify(msg, 'error');
    } finally {
      setIsExportingPng(false);
    }
  };

  const storeTitle = template.storeName || brand.name;
  const storeAddress = template.address || brand.address;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cetak Faktur dan Struk"
      className="no-print-backdrop fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
    >
      <div
        className={`bg-white rounded-2xl w-full ${
          format === 'a4' ? 'max-w-xl' : 'max-w-md'
        } max-h-[94vh] flex flex-col p-3.5 sm:p-5 shadow-2xl space-y-3 border border-stone-200 my-auto transition-all`}
      >
        {/* Modal Top Bar */}
        <div className="no-print flex items-center justify-between gap-2 pb-2 border-b border-stone-100 shrink-0">
          <div className="min-w-0">
            <h3 className="font-bold text-stone-900 text-sm">Cetak Faktur Langsung</h3>
            <p className="text-[11px] text-stone-500 truncate">
              Browser/PDF, PNG, atau Bluetooth — bisa dikustomisasi
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau faktur"
            className="p-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-600 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format Switcher + Kustomisasi Toggle */}
        <div className="no-print flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Pilih ukuran kertas faktur"
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-100 flex-1"
          >
            {[
              { id: '58mm' as const, label: 'Struk 58mm' },
              { id: '80mm' as const, label: 'Struk 80mm' },
              { id: 'a4' as const, label: 'Faktur A4' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleChangeFormat(opt.id)}
                aria-pressed={format === opt.id}
                className={`py-1.5 px-1.5 rounded-lg text-[11px] font-bold transition ${
                  format === opt.id
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCustomize((prev) => !prev)}
            aria-expanded={showCustomize}
            className={`px-2.5 py-2 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 border transition shrink-0 ${
              showCustomize
                ? 'bg-bakery-600 text-white border-bakery-600 shadow-xs'
                : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Kustomisasi</span>
          </button>
        </div>

        {/* Scrollable Content: Customization Panel + Live Preview */}
        <div className="overflow-y-auto space-y-3 pr-0.5 flex-1 min-h-0">
          {showCustomize && (
            <div className="no-print bg-stone-50 border border-stone-200 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-800">
                  Kustomisasi Isi &amp; Tampilan Faktur
                </span>
                <button
                  type="button"
                  onClick={resetTemplate}
                  className="text-[11px] font-semibold text-bakery-700 hover:underline inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Default</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-stone-600">Nama Toko</span>
                  <input
                    type="text"
                    value={template.storeName}
                    onChange={(e) => updateTemplate({ storeName: e.target.value })}
                    placeholder={brand.name}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-500"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-stone-600">Alamat Toko</span>
                  <input
                    type="text"
                    value={template.address}
                    onChange={(e) => updateTemplate({ address: e.target.value })}
                    placeholder="Contoh: Heliconia V"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-500"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-stone-600">No. HP / ID Toko</span>
                  <input
                    type="text"
                    value={template.phoneOrCode}
                    onChange={(e) => updateTemplate({ phoneOrCode: e.target.value })}
                    placeholder="Contoh: 0812-3456-7890"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-500"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-stone-600">Nama Kasir</span>
                  <input
                    type="text"
                    value={template.cashierName}
                    onChange={(e) => updateTemplate({ cashierName: e.target.value })}
                    placeholder="Contoh: rasyid ramadhan"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-500"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-stone-600">Footer Baris 1</span>
                  <input
                    type="text"
                    value={template.footerTitle}
                    onChange={(e) => updateTemplate({ footerTitle: e.target.value })}
                    placeholder="Contoh: Link Kritik dan Saran"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-500"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-stone-600">
                    Footer Baris 2 (Link)
                  </span>
                  <input
                    type="text"
                    value={template.footerSubtitle}
                    onChange={(e) => updateTemplate({ footerSubtitle: e.target.value })}
                    placeholder="Contoh: olshopin.com/f/..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-500"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] text-stone-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={template.showLogo}
                    onChange={(e) => updateTemplate({ showLogo: e.target.checked })}
                    className="rounded border-stone-300 text-bakery-600 focus:ring-bakery-500"
                  />
                  <span>Tampilkan Logo</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={template.showCashier}
                    onChange={(e) => updateTemplate({ showCashier: e.target.checked })}
                    className="rounded border-stone-300 text-bakery-600 focus:ring-bakery-500"
                  />
                  <span>Tampilkan Kasir</span>
                </label>

                {format !== 'a4' && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={template.sawtoothEdge}
                      onChange={(e) => updateTemplate({ sawtoothEdge: e.target.checked })}
                      className="rounded border-stone-300 text-bakery-600 focus:ring-bakery-500"
                    />
                    <span>Kertas Bergigi</span>
                  </label>
                )}
              </div>

              {format !== 'a4' && (
                <label className="block space-y-1 pt-1 border-t border-stone-200/70">
                  <span className="text-[11px] font-medium text-stone-600">
                    Mode Cetak Bluetooth Thermal
                  </span>
                  <select
                    value={template.bluetoothPrintMode ?? 'graphic'}
                    onChange={(e) =>
                      updateTemplate({
                        bluetoothPrintMode: e.target.value as 'graphic' | 'text',
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-bakery-500/30 focus:border-bakery-500"
                  >
                    <option value="graphic">Grafis — Persis Preview + Logo (Direkomendasikan)</option>
                    <option value="text">Teks Cepat — ESC/POS + Logo</option>
                  </select>
                </label>
              )}
            </div>
          )}

          {/* Receipt Preview Area */}
          <div id="print-area" className="tabular-nums font-sans">
            {format === 'a4' ? (
              <div className="rounded-xl border border-stone-200/90 p-3.5 sm:p-4 bg-stone-50/40 text-stone-800 text-xs space-y-3">
                <div className="flex items-start justify-between gap-3 border-b-2 border-stone-800 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {template.showLogo && (
                      <img
                        src={logoSrc}
                        onError={(e) => {
                          e.currentTarget.src = fallbackLogo;
                        }}
                        referrerPolicy="no-referrer"
                        alt={`Logo ${storeTitle}`}
                        className="w-11 h-11 rounded-full object-cover border border-stone-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm text-stone-900 truncate">
                        {storeTitle}
                      </p>
                      {storeAddress && (
                        <p className="text-[10px] text-stone-500 leading-snug">{storeAddress}</p>
                      )}
                      {template.phoneOrCode && (
                        <p className="text-[10px] text-stone-500 leading-snug">
                          {template.phoneOrCode}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-extrabold text-xs text-bakery-700 tracking-wide">
                      FAKTUR TRANSAKSI
                    </p>
                    <p className="font-bold text-[11px] text-stone-900">
                      No.{receipt.id} · {receipt.title}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 bg-white rounded-xl border border-stone-200 p-2.5 text-[11px]">
                  <div className="space-y-0.5">
                    <p>
                      <span className="text-stone-500">Pelanggan:</span>{' '}
                      <strong>{receipt.customer}</strong>
                    </p>
                    {receipt.customerPhone && (
                      <p>
                        <span className="text-stone-500">HP:</span> {receipt.customerPhone}
                      </p>
                    )}
                    {receipt.dueDate && (
                      <p>
                        <span className="text-stone-500">Ambil:</span> {receipt.dueDate}
                      </p>
                    )}
                  </div>
                  <div className="text-right space-y-0.5">
                    <p>{formatDate(receipt.date)}</p>
                    {template.showCashier && template.cashierName && (
                      <p>
                        <span className="text-stone-500">Kasir:</span>{' '}
                        <strong>{template.cashierName}</strong>
                      </p>
                    )}
                    <p>
                      <span className="text-stone-500">Metode:</span>{' '}
                      <strong>{receipt.payment}</strong>
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto bg-white rounded-xl border border-stone-200">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-stone-100 text-stone-600 border-b border-stone-200">
                        <th className="py-2 px-2.5 font-semibold">Item</th>
                        <th className="py-2 px-2 font-semibold text-center">Qty</th>
                        <th className="py-2 px-2 font-semibold text-right">Harga</th>
                        <th className="py-2 px-2.5 font-semibold text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {receipt.items.map((it, idx) => (
                        <tr key={`${it.id}-${idx}`}>
                          <td className="py-2 px-2.5 font-semibold text-stone-900">{it.name}</td>
                          <td className="py-2 px-2 text-center">{it.qty}</td>
                          <td className="py-2 px-2 text-right">{formatRupiah(it.price)}</td>
                          <td className="py-2 px-2.5 text-right font-bold">
                            {formatRupiah(it.price * it.qty)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="ml-auto max-w-[230px] space-y-1 text-[11px]">
                  {receipt.discount > 0 && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-stone-500">Subtotal</span>
                        <span>{formatRupiah(receipt.subtotal)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-500">Diskon</span>
                        <span>-{formatRupiah(receipt.discount)}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between font-extrabold text-xs pt-1 border-t border-stone-300">
                    <span>Total</span>
                    <span>{formatRupiah(receipt.total)}</span>
                  </div>
                  {receipt.paidAmount !== undefined ? (
                    <>
                      <div className="flex justify-between">
                        <span>Bayar ({receipt.payment})</span>
                        <span>{formatRupiah(receipt.paidAmount)}</span>
                      </div>
                      <div
                        className={`flex justify-between font-bold ${
                          remain > 0 ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        <span>{remain > 0 ? 'Sisa Tagihan' : 'Status'}</span>
                        <span>{remain > 0 ? formatRupiah(remain) : 'LUNAS'}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span>Bayar ({receipt.payment})</span>
                        <span>
                          {formatRupiah(
                            receipt.cashReceived && receipt.cashReceived > 0
                              ? receipt.cashReceived
                              : receipt.total
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Kembali</span>
                        <span>{formatRupiah(receipt.change || 0)}</span>
                      </div>
                    </>
                  )}
                </div>

                {receipt.note && (
                  <p className="bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 text-[11px] text-amber-900">
                    Catatan: {receipt.note}
                  </p>
                )}

                {(template.footerTitle || template.footerSubtitle) && (
                  <div className="text-center text-[11px] text-stone-600 pt-1">
                    {template.footerTitle && <p>{template.footerTitle}</p>}
                    {template.footerSubtitle && <p>{template.footerSubtitle}</p>}
                  </div>
                )}
              </div>
            ) : (
              /* Thermal Receipt Layout matching user reference */
              <div
                className={
                  template.sawtoothEdge
                    ? 'bg-zinc-950 p-3 rounded-xl'
                    : 'bg-white border border-stone-200 rounded-xl'
                }
              >
                <div className={format === '58mm' ? 'max-w-[272px] mx-auto' : 'w-full'}>
                  {template.sawtoothEdge && <SawtoothEdge direction="top" />}

                  <div className="bg-white px-4 py-4 text-stone-900 text-[12px] leading-relaxed">
                    {/* Store Header */}
                    <div className="text-center space-y-0.5 pb-3">
                      {template.showLogo && (
                        <img
                          src={logoSrc}
                          onError={(e) => {
                            e.currentTarget.src = fallbackLogo;
                          }}
                          referrerPolicy="no-referrer"
                          alt={`Logo ${storeTitle}`}
                          className="w-14 h-14 rounded-full object-cover mx-auto mb-2"
                        />
                      )}
                      <p className="text-[17px] font-medium tracking-tight text-stone-900">
                        {storeTitle}
                      </p>
                      {storeAddress && <p className="text-[11.5px] text-stone-700">{storeAddress}</p>}
                      {template.phoneOrCode && (
                        <p className="text-[11.5px] text-stone-700 break-all">
                          {template.phoneOrCode}
                        </p>
                      )}
                    </div>

                    <div className="border-t border-dashed border-stone-400 my-2.5" />

                    {/* 2-Column Metadata */}
                    <div className="space-y-0.5 text-[11.5px] text-stone-800">
                      <div className="flex justify-between gap-2">
                        <span>{dateStr}</span>
                        {template.showCashier && template.cashierName ? (
                          <span className="text-right font-medium">{template.cashierName}</span>
                        ) : (
                          <span />
                        )}
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>{timeStr || '-'}</span>
                        <span className="text-right truncate max-w-[60%]">{receipt.customer}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>No.{receipt.id}</span>
                        {(receipt.dueDate || receipt.customerPhone) && (
                          <span className="text-right text-stone-600">
                            {receipt.dueDate ? `Ambil: ${receipt.dueDate}` : receipt.customerPhone}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-dashed border-stone-400 my-2.5" />

                    {/* Items */}
                    <div className="space-y-2 py-0.5">
                      {receipt.items.map((it, idx) => (
                        <div key={`${it.id}-${idx}`} className="text-[12px]">
                          <p className="font-bold text-stone-900 leading-snug">{it.name}</p>
                          <div className="flex justify-between gap-2 text-stone-800">
                            <span>
                              {it.qty} x {formatUnitNumber(it.price)}
                            </span>
                            <span>{formatRupiah(Number(it.price) * Number(it.qty))}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="border-t border-dashed border-stone-400 my-2.5" />

                    {/* Summary */}
                    <div className="space-y-1 text-[12px] text-stone-900">
                      {receipt.discount > 0 && (
                        <>
                          <div className="flex justify-between">
                            <span>Subtotal</span>
                            <span>{formatRupiah(receipt.subtotal)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Diskon</span>
                            <span>-{formatRupiah(receipt.discount)}</span>
                          </div>
                        </>
                      )}
                      <div className="flex justify-between">
                        <span>Total</span>
                        <span>{formatRupiah(receipt.total)}</span>
                      </div>
                      {receipt.paidAmount !== undefined ? (
                        <>
                          <div className="flex justify-between">
                            <span>Bayar ({receipt.payment})</span>
                            <span>{formatRupiah(receipt.paidAmount)}</span>
                          </div>
                          <div
                            className={`flex justify-between ${
                              remain > 0 ? 'font-bold text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            <span>Sisa</span>
                            <span>{formatRupiah(remain)}</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex justify-between">
                            <span>Bayar ({receipt.payment})</span>
                            <span>
                              {formatRupiah(
                                receipt.cashReceived && receipt.cashReceived > 0
                                  ? receipt.cashReceived
                                  : receipt.total
                              )}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>Kembali</span>
                            <span>{formatRupiah(receipt.change || 0)}</span>
                          </div>
                        </>
                      )}
                    </div>

                    {receipt.note && (
                      <div className="border-t border-dashed border-stone-400 mt-2.5 pt-2 text-[11px] text-stone-600">
                        Catatan: {receipt.note}
                      </div>
                    )}

                    {(template.footerTitle || template.footerSubtitle) && (
                      <div className="text-center text-[11.5px] text-stone-800 pt-4 space-y-0.5">
                        {template.footerTitle && <p>{template.footerTitle}</p>}
                        {template.footerSubtitle && <p>{template.footerSubtitle}</p>}
                      </div>
                    )}
                  </div>

                  {template.sawtoothEdge && <SawtoothEdge direction="bottom" />}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Connected Bluetooth Status */}
        {connectedPrinter && (
          <div className="no-print flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 shrink-0">
            <span className="inline-flex items-center gap-1.5 font-semibold truncate">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              Terhubung: {connectedPrinter}
            </span>
            <button
              type="button"
              onClick={() => {
                disconnectBluetoothPrinter();
                setConnectedPrinter(null);
              }}
              className="text-rose-700 font-bold hover:underline shrink-0"
            >
              Putus
            </button>
          </div>
        )}

        {/* Action Buttons */}
        <div className="no-print space-y-2 pt-1 shrink-0">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDirectPrint}
              className="py-2.5 px-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak / PDF</span>
            </button>

            <button
              type="button"
              disabled={isExportingPng}
              onClick={() => void handleDownloadPng()}
              className="py-2.5 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExportingPng ? 'Memproses...' : 'Simpan PNG'}</span>
            </button>
          </div>

          {format !== 'a4' && (
            <button
              type="button"
              disabled={isPrintingBt || !btSupported}
              onClick={() => void handleBluetoothPrint()}
              className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                btSupported
                  ? 'bg-bakery-600 hover:bg-bakery-700 text-white shadow-xs disabled:opacity-60'
                  : 'bg-stone-100 text-stone-400 cursor-not-allowed'
              }`}
            >
              <Bluetooth className="w-3.5 h-3.5" />
              <span>
                {isPrintingBt
                  ? 'Mengirim ke Printer...'
                  : btSupported
                  ? connectedPrinter
                    ? `Cetak Langsung ke ${connectedPrinter}`
                    : `Cetak Bluetooth Thermal (${format})`
                  : 'Bluetooth Thermal hanya tersedia di Chrome'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
