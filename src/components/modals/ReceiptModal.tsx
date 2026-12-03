import React from 'react';
import { Printer } from 'lucide-react';
import type { BrandConfig, ReceiptData } from '../../types/erp';
import { formatDate, formatRupiah, getBrandFallbackLogo } from '../../utils/format';

interface ReceiptModalProps {
  receipt: ReceiptData | null;
  brand: BrandConfig;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ receipt, brand, onClose }) => {
  if (!receipt) return null;
  const fallbackLogo = getBrandFallbackLogo();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Struk Transaksi"
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4 border border-stone-200">
        <div id="print-area" className="text-xs font-mono space-y-2.5 text-stone-800 tabular-nums">
          <div className="text-center border-b border-dashed border-stone-300 pb-2.5">
            <img
              src={brand.logo || fallbackLogo}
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
            <p>Pelanggan: {receipt.customer}</p>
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
            {receipt.paidAmount !== undefined && (
              <>
                <div className="flex justify-between">
                  <span>Terbayar</span>
                  <span>{formatRupiah(receipt.paidAmount)}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Sisa</span>
                  <span>{formatRupiah(Math.max(0, receipt.total - receipt.paidAmount))}</span>
                </div>
              </>
            )}
          </div>

          <p className="text-center text-[10px] text-stone-400 pt-2">
            Terima kasih telah berbelanja!
          </p>
        </div>

        <div className="no-print flex gap-2 pt-2 border-t border-stone-100">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-50"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Struk</span>
          </button>
        </div>
      </div>
    </div>
  );
};
