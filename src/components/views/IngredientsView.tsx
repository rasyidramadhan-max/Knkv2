import React from 'react';
import { ReceiptText } from 'lucide-react';
import type { Ingredient, PurchaseNota } from '../../types/erp';
import { formatRupiah } from '../../utils/format';

interface IngredientsViewProps {
  ingredients: Ingredient[];
  purchases: PurchaseNota[];
  onOpenNewIngredient: () => void;
  onOpenPurchaseNota: (preselectIngId?: string) => void;
  onDeleteIngredient: (ing: Ingredient) => void;
}

export const IngredientsView: React.FC<IngredientsViewProps> = ({
  ingredients,
  purchases,
  onOpenNewIngredient,
  onOpenPurchaseNota,
  onDeleteIngredient,
}) => {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white p-4 rounded-2xl border border-stone-200/80">
        <div>
          <h3 className="font-bold text-stone-900 text-sm">Stok Bahan Baku Dapur</h3>
          <p className="text-[11px] text-stone-500">
            Pembelian dicatat sesuai harga total aktual pada nota supplier
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onOpenPurchaseNota()}
            className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition inline-flex items-center gap-1.5"
          >
            <ReceiptText className="w-3.5 h-3.5" />
            <span>Input Pembelian (Nota)</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewIngredient}
            className="px-3.5 py-2.5 rounded-xl bg-bakery-600 hover:bg-bakery-700 text-white text-xs font-semibold transition"
          >
            + Bahan Baru
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50 text-[11px] text-stone-500 border-b border-stone-200">
                <th className="py-3 px-5 font-semibold">Bahan Baku</th>
                <th className="py-3 px-4 font-semibold text-center">Stok Saat Ini</th>
                <th className="py-3 px-4 font-semibold text-right">Harga Satuan Terakhir</th>
                <th className="py-3 px-5 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {ingredients.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-stone-400">
                    Belum ada data bahan baku.
                  </td>
                </tr>
              ) : (
                ingredients.map((i) => {
                  const low = Number(i.stock) <= Number(i.minStock);
                  return (
                    <tr key={i.id} className="hover:bg-stone-50">
                      <td className="py-3 px-5">
                        <p className="font-bold text-xs sm:text-sm text-stone-900">{i.name}</p>
                        <p className="text-[11px] text-stone-400">
                          Min: {i.minStock} {i.unit}
                          {low ? ' · Stok Menipis' : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`text-xs font-bold ${
                            low ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {i.stock} {i.unit}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-semibold text-stone-700">
                        {formatRupiah(i.costPerUnit)} / {i.unit}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap space-x-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenPurchaseNota(i.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold"
                        >
                          + Beli Nota
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteIngredient(i)}
                          aria-label={`Hapus bahan ${i.name}`}
                          className="text-xs font-semibold text-rose-600 hover:underline"
                        >
                          Hapus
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

      {/* Riwayat Nota Pembelian */}
      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-100">
          <h3 className="font-bold text-stone-900 text-sm">Riwayat Nota Pembelian Bahan Baku</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50 text-[11px] text-stone-500 border-b border-stone-200">
                <th className="py-3 px-5 font-semibold">No. Nota & Tanggal</th>
                <th className="py-3 px-4 font-semibold">Supplier</th>
                <th className="py-3 px-4 font-semibold">Rincian Item (Harga Aktual)</th>
                <th className="py-3 px-5 font-semibold text-right">Total Nota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {purchases.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-stone-400">
                    Belum ada nota pembelian.
                  </td>
                </tr>
              ) : (
                purchases.map((n) => (
                  <tr key={n.id} className="hover:bg-stone-50">
                    <td className="py-3 px-5 whitespace-nowrap">
                      <p className="font-bold text-xs text-stone-900">{n.id}</p>
                      <p className="text-[11px] text-stone-400">{n.date}</p>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-stone-700">{n.supplier}</td>
                    <td className="py-3 px-4 text-[11px] text-stone-600">
                      {(n.items || [])
                        .map(
                          (it) =>
                            `${it.name} (${it.qty} ${it.unit} = ${formatRupiah(it.actualTotal)})`
                        )
                        .join(', ')}
                      {n.extraFee > 0 ? ` + Ongkir ${formatRupiah(n.extraFee)}` : ''}
                    </td>
                    <td className="py-3 px-5 text-right text-xs font-extrabold text-rose-600 whitespace-nowrap">
                      {formatRupiah(n.total)}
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
