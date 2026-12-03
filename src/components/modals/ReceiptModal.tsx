import React, { useEffect, useState } from 'react';
import { Bluetooth, CheckCircle2, Download, Printer, X } from 'lucide-react';
import type { BrandConfig, ReceiptData } from '../../types/erp';
import { formatDate, formatRupiah, getBrandFallbackLogo } from '../../utils/format';
import {
  disconnectBluetoothPrinter,
  getConnectedPrinterName,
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

function loadSavedFormat(): ReceiptPaperFormat {
  try {
    const val = localStorage.getItem(FORMAT_STORAGE_KEY);
    if (val === '58mm' || val === '80mm' || val === 'a4') return val;
  } catch {
    // ignore storage errors
  }
  return '80mm';
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  receipt,
  brand,
  onClose,
  onNotify,
}) => {
  const [format, setFormat] = useState<ReceiptPaperFormat>(loadSavedFormat);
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

  if (!receipt) return null;

  const fallbackLogo = getBrandFallbackLogo();
  const logoSrc = brand.logo || fallbackLogo;
  const btSupported = isWebBluetoothSupported();
  const remain =
    receipt.paidAmount !== undefined
      ? Math.max(0, Number(receipt.total) - Number(receipt.paidAmount))
      : 0;

  const handleChangeFormat = (next: ReceiptPaperFormat) => {
    setFormat(next);
    try {
      localStorage.setItem(FORMAT_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const handleDirectPrint = () => {
    printReceiptDirectIframe(receipt, brand, format, logoSrc);
  };

  const handleBluetoothPrint = async () => {
    const paperWidth = format === '58mm' ? '58mm' : '80mm';
    setIsPrintingBt(true);
    try {
      const res = await printViaWebBluetooth(receipt, brand, paperWidth);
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
      const blob = await renderReceiptPngBlob(receipt, brand, format);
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cetak Faktur dan Struk"
      className="no-print-backdrop fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div
        className={`bg-white rounded-2xl w-full ${
          format === 'a4' ? 'max-w-xl' : 'max-w-sm'
        } p-4 sm:p-5 shadow-2xl space-y-3.5 border border-stone-200 my-auto transition-all`}
      >
        {/* Modal Top Bar + Format Switcher */}
        <div className="no-print flex items-center justify-between gap-2 pb-2.5 border-b border-stone-100">
          <div>
            <h3 className="font-bold text-stone-900 text-sm">Cetak Faktur Langsung</h3>
            <p className="text-[11px] text-stone-500">
              Cetak langsung via Browser/PDF, PNG, atau Bluetooth tanpa RawBT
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

        <div
          role="group"
          aria-label="Pilih ukuran kertas faktur"
          className="no-print grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-stone-100"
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
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
                format === opt.id
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Preview Area */}
        <div
          id="print-area"
          className={`max-h-[54vh] overflow-y-auto rounded-xl border border-stone-200/80 p-3.5 sm:p-4 bg-stone-50/40 text-stone-800 tabular-nums ${
            format === 'a4' ? 'font-sans text-xs space-y-3' : 'font-mono text-xs space-y-2.5'
          }`}
        >
          {format === 'a4' ? (
            <>
              <div className="flex items-start justify-between gap-3 border-b-2 border-stone-800 pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={logoSrc}
                    onError={(e) => {
                      e.currentTarget.src = fallbackLogo;
                    }}
                    referrerPolicy="no-referrer"
                    alt={`Logo ${brand.name}`}
                    className="w-10 h-10 rounded-lg object-cover border border-stone-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-extrabold text-sm text-stone-900 truncate">{brand.name}</p>
                    <p className="text-[10px] text-stone-500 leading-snug">{brand.address}</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-extrabold text-xs text-bakery-700 tracking-wide">
                    FAKTUR TRANSAKSI
                  </p>
                  <p className="font-bold text-[11px] text-stone-900">
                    {receipt.id} · {receipt.title}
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
                <div className="flex justify-between">
                  <span className="text-stone-500">Subtotal</span>
                  <span>{formatRupiah(receipt.subtotal)}</span>
                </div>
                {receipt.discount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-stone-500">Diskon</span>
                    <span>-{formatRupiah(receipt.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-extrabold text-xs pt-1 border-t border-stone-300">
                  <span>TOTAL</span>
                  <span>{formatRupiah(receipt.total)}</span>
                </div>
                {receipt.cashReceived !== undefined && receipt.cashReceived > 0 && (
                  <>
                    <div className="flex justify-between">
                      <span>Diterima</span>
                      <span>{formatRupiah(receipt.cashReceived)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Kembalian</span>
                      <span>{formatRupiah(receipt.change || 0)}</span>
                    </div>
                  </>
                )}
                {receipt.paidAmount !== undefined && (
                  <>
                    <div className="flex justify-between">
                      <span>Terbayar</span>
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
                )}
              </div>

              {receipt.note && (
                <p className="bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 text-[11px] text-amber-900">
                  Catatan: {receipt.note}
                </p>
              )}
            </>
          ) : (
            <>
              <div className="text-center border-b border-dashed border-stone-300 pb-2.5">
                <img
                  src={logoSrc}
                  onError={(e) => {
                    e.currentTarget.src = fallbackLogo;
                  }}
                  referrerPolicy="no-referrer"
                  alt={`Logo ${brand.name}`}
                  className="w-10 h-10 rounded-xl object-cover mx-auto mb-1.5"
                />
                <p className="font-bold text-sm">{brand.name}</p>
                <p className="text-[10px] text-stone-500">{brand.address}</p>
              </div>

              <div className="text-[11px] space-y-0.5">
                <p>
                  No: <strong>{receipt.id}</strong> ({receipt.title})
                </p>
                <p>Tgl: {formatDate(receipt.date)}</p>
                <p>
                  Pelanggan: {receipt.customer}
                  {receipt.customerPhone ? ` (${receipt.customerPhone})` : ''}
                </p>
                {receipt.dueDate && <p>Ambil: {receipt.dueDate}</p>}
                <p>Metode: {receipt.payment}</p>
              </div>

              <div className="border-y border-dashed border-stone-300 py-2 space-y-1">
                {receipt.items.map((it, idx) => (
                  <div key={`${it.id}-${idx}`} className="flex justify-between gap-2">
                    <span>
                      {it.name} x{it.qty}
                    </span>
                    <span>{formatRupiah(it.price * it.qty)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatRupiah(receipt.subtotal)}</span>
                </div>
                {receipt.discount > 0 && (
                  <div className="flex justify-between">
                    <span>Diskon</span>
                    <span>-{formatRupiah(receipt.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-xs pt-1 border-t border-stone-200">
                  <span>TOTAL</span>
                  <span>{formatRupiah(receipt.total)}</span>
                </div>
                {receipt.cashReceived !== undefined && receipt.cashReceived > 0 && (
                  <>
                    <div className="flex justify-between">
                      <span>Diterima</span>
                      <span>{formatRupiah(receipt.cashReceived)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Kembalian</span>
                      <span>{formatRupiah(receipt.change || 0)}</span>
                    </div>
                  </>
                )}
                {receipt.paidAmount !== undefined && (
                  <>
                    <div className="flex justify-between">
                      <span>Terbayar</span>
                      <span>{formatRupiah(receipt.paidAmount)}</span>
                    </div>
                    <div className="flex justify-between font-bold">
                      <span>Sisa</span>
                      <span>{formatRupiah(remain)}</span>
                    </div>
                  </>
                )}
              </div>

              {receipt.note && (
                <p className="text-[10px] text-amber-800 border-t border-dashed border-stone-300 pt-2">
                  Catatan: {receipt.note}
                </p>
              )}

              <p className="text-center text-[10px] text-stone-400 pt-1">
                Terima kasih telah berbelanja!
              </p>
            </>
          )}
        </div>

        {/* Connected Bluetooth Status */}
        {connectedPrinter && (
          <div className="no-print flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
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
        <div className="no-print space-y-2 pt-1">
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
