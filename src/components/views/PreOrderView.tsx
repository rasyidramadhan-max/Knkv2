import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import type { POStatus, PreOrder } from '../../types/erp';
import { formatRupiah } from '../../utils/format';

interface PreOrderViewProps {
  preorders: PreOrder[];
  isMobileMode: boolean;
  onOpenNewPO: () => void;
  onUpdateStatus: (poId: string, status: POStatus) => void;
  onPrintPO: (po: PreOrder) => void;
  onOpenPayPO: (po: PreOrder) => void;
}

const STATUS_OPTIONS: POStatus[] = [
  'Menunggu',
  'Diproses',
  'Siap Diambil',
  'Selesai',
  'Dibatalkan',
];

export const PreOrderView: React.FC<PreOrderViewProps> = ({
  preorders,
  isMobileMode,
  onOpenNewPO,
  onUpdateStatus,
  onPrintPO,
  onOpenPayPO,
}) => {
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const filtered = preorders.filter(
    (p) =>
      (statusFilter === 'all' || p.status === statusFilter) &&
      (p.customer.toLowerCase().includes(search.toLowerCase()) ||
        p.id.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white p-3.5 sm:p-4 rounded-2xl border border-stone-200/80">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            aria-label="Filter status Pre-Order"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-medium shrink-0"
          >
            <option value="all">Semua</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            type="text"
            aria-label="Cari Pre-Order"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pelanggan / ID PO..."
            className="flex-1 min-w-0 sm:w-56 px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs"
          />
        </div>
        <button
          type="button"
          onClick={onOpenNewPO}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 sm:py-2.5 rounded-xl bg-bakery-600 hover:bg-bakery-700 text-white text-xs font-semibold transition"
        >
          + Buat Pre-Order Baru
        </button>
      </div>

      <div className={`grid gap-3 sm:gap-4 ${isMobileMode ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
        {filtered.length === 0 ? (
          <div className="col-span-full py-10 text-center text-xs text-stone-400 bg-white rounded-2xl border border-stone-200">
            Tidak ada data Pre-Order.
          </div>
        ) : (
          filtered.map((po) => {
            const remain = Math.max(0, Number(po.total) - Number(po.paidAmount));
            const isPaid = remain === 0;
            return (
              <div
                key={po.id}
                className="bg-white rounded-2xl border border-stone-200/80 p-3.5 sm:p-4 space-y-2.5 sm:space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-stone-900 text-sm">{po.id}</span>
                      <span
                        className={`text-[11px] font-bold tabular-nums ${
                          isPaid ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        · {isPaid ? 'LUNAS' : `Sisa ${formatRupiah(remain)}`}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-stone-700 mt-0.5">
                      {po.customer}
                      {po.phone ? ` · ${po.phone}` : ''}
                    </p>
                    <p className="text-[11px] text-bakery-700 font-semibold">
                      Ambil: {po.dueDate}
                    </p>
                  </div>
                  <select
                    aria-label={`Ubah status ${po.id}`}
                    value={po.status}
                    onChange={(e) => onUpdateStatus(po.id, e.target.value as POStatus)}
                    className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-[11px] font-bold"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="bg-stone-50 rounded-xl p-2.5 space-y-1 text-xs tabular-nums">
                  {po.items.map((it, idx) => (
                    <div key={`${it.id}-${idx}`} className="flex justify-between">
                      <span>
                        {it.name} x{it.qty}
                      </span>
                      <span className="font-semibold">{formatRupiah(it.price * it.qty)}</span>
                    </div>
                  ))}
                  {po.note && (
                    <p className="text-[11px] text-amber-800 pt-1 border-t border-stone-200">
                      Catatan: {po.note}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-extrabold text-stone-900 tabular-nums">
                    Total: {formatRupiah(po.total)}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPrintPO(po)}
                      className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-700 inline-flex items-center gap-1"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Faktur</span>
                    </button>
                    {!isPaid && po.status !== 'Dibatalkan' && (
                      <button
                        type="button"
                        onClick={() => onOpenPayPO(po)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        Bayar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
