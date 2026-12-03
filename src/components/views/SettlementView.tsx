import React from 'react';
import type { PreOrder } from '../../types/erp';
import { formatDate, formatRupiah } from '../../utils/format';

interface SettlementViewProps {
  preorders: PreOrder[];
  isMobileMode: boolean;
  onOpenPayPO: (po: PreOrder) => void;
}

export const SettlementView: React.FC<SettlementViewProps> = ({
  preorders,
  isMobileMode,
  onOpenPayPO,
}) => {
  const active = preorders.filter((p) => p.status !== 'Dibatalkan');
  const unpaid = active.filter((p) => Number(p.total) - Number(p.paidAmount) > 0);
  const totalRemaining = unpaid.reduce(
    (sum, p) => sum + (Number(p.total) - Number(p.paidAmount)),
    0
  );
  const totalPaid = active.reduce((sum, p) => sum + Number(p.paidAmount), 0);

  const allPayments = preorders
    .flatMap((po) =>
      (po.payments || []).map((pay) => ({
        ...pay,
        poId: po.id,
        customer: po.customer,
      }))
    )
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div className="space-y-5">
      <div
        className={`grid gap-3.5 ${
          isMobileMode ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-3'
        }`}
      >
        <div className="bg-rose-50 rounded-2xl p-4 border border-rose-200">
          <p className="text-xs font-semibold text-rose-800">Total Sisa Piutang PO</p>
          <p className="text-xl font-extrabold text-rose-900 mt-1 tabular-nums">
            {formatRupiah(totalRemaining)}
          </p>
        </div>
        <div className="bg-amber-50 rounded-2xl p-4 border border-amber-200">
          <p className="text-xs font-semibold text-amber-800">Tagihan Belum Lunas</p>
          <p className="text-xl font-extrabold text-amber-900 mt-1 tabular-nums">
            {unpaid.length} PO
          </p>
        </div>
        <div className="bg-emerald-50 rounded-2xl p-4 border border-emerald-200 col-span-2 lg:col-span-1">
          <p className="text-xs font-semibold text-emerald-800">Total Uang PO Masuk</p>
          <p className="text-xl font-extrabold text-emerald-900 mt-1 tabular-nums">
            {formatRupiah(totalPaid)}
          </p>
        </div>
      </div>

      {/* Tagihan Belum Lunas */}
      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-100">
          <h3 className="font-bold text-stone-900 text-sm">Tagihan Pre-Order Belum Lunas</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50 text-[11px] text-stone-500 border-b border-stone-200">
                <th className="py-3 px-4 font-semibold">PO & Pelanggan</th>
                <th className="py-3 px-4 font-semibold text-right">Total</th>
                <th className="py-3 px-4 font-semibold text-right">Terbayar</th>
                <th className="py-3 px-4 font-semibold text-right">Sisa Tagihan</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {unpaid.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-emerald-700 font-semibold">
                    Semua Pre-Order sudah lunas!
                  </td>
                </tr>
              ) : (
                unpaid.map((po) => {
                  const rem = Number(po.total) - Number(po.paidAmount);
                  return (
                    <tr key={po.id} className="hover:bg-stone-50">
                      <td className="py-3 px-4">
                        <p className="font-bold text-xs text-stone-900">
                          {po.id} — {po.customer}
                        </p>
                        <p className="text-[11px] text-stone-400">
                          Ambil: {po.dueDate} · {po.status}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-semibold">
                        {formatRupiah(po.total)}
                      </td>
                      <td className="py-3 px-4 text-right text-xs text-emerald-700 font-semibold">
                        {formatRupiah(po.paidAmount)}
                      </td>
                      <td className="py-3 px-4 text-right text-xs text-rose-600 font-extrabold">
                        {formatRupiah(rem)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenPayPO(po)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
                        >
                          Lunasi / Bayar
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Riwayat Pembayaran PO */}
      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-100">
          <h3 className="font-bold text-stone-900 text-sm">Riwayat Pembayaran & Pelunasan PO</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50 text-[11px] text-stone-500 border-b border-stone-200">
                <th className="py-3 px-4 font-semibold">Waktu</th>
                <th className="py-3 px-4 font-semibold">ID PO & Pelanggan</th>
                <th className="py-3 px-4 font-semibold">Jenis & Metode</th>
                <th className="py-3 px-4 font-semibold text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {allPayments.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-xs text-stone-400">
                    Belum ada riwayat pembayaran PO.
                  </td>
                </tr>
              ) : (
                allPayments.map((p, idx) => (
                  <tr key={`${p.poId}-${p.date}-${idx}`} className="hover:bg-stone-50">
                    <td className="py-3 px-4 text-[11px] text-stone-500 whitespace-nowrap">
                      {formatDate(p.date)}
                    </td>
                    <td className="py-3 px-4 text-xs font-bold text-stone-900">
                      {p.poId} — {p.customer}
                    </td>
                    <td className="py-3 px-4 text-xs text-stone-600">
                      {p.type} ({p.method})
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-extrabold text-emerald-700">
                      +{formatRupiah(p.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
