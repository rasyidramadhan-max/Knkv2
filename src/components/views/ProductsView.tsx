import React from 'react';
import type { Product } from '../../types/erp';
import { formatRupiah, getProductFallbackImage } from '../../utils/format';

interface ProductsViewProps {
  products: Product[];
  onOpenProductModal: (product?: Product) => void;
  onOpenBOMModal: (product: Product) => void;
  onDeleteProduct: (product: Product) => void;
}

export const ProductsView: React.FC<ProductsViewProps> = ({
  products,
  onOpenProductModal,
  onOpenBOMModal,
  onDeleteProduct,
}) => {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-stone-200/80">
        <div>
          <h3 className="font-bold text-stone-900 text-sm">Daftar Produk Bakery</h3>
          <p className="text-[11px] text-stone-500">
            Semua produk menggunakan foto, harga jual, HPP, dan resep BOM
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenProductModal()}
          className="px-4 py-2.5 rounded-xl bg-bakery-600 hover:bg-bakery-700 text-white text-xs font-semibold transition shrink-0"
        >
          + Tambah Produk
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50 text-[11px] text-stone-500 border-b border-stone-200">
                <th className="py-3 px-5 font-semibold">Produk</th>
                <th className="py-3 px-4 font-semibold">Kategori</th>
                <th className="py-3 px-4 font-semibold text-right">HPP</th>
                <th className="py-3 px-4 font-semibold text-right">Harga Jual</th>
                <th className="py-3 px-4 font-semibold text-center">Stok</th>
                <th className="py-3 px-5 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {products.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-stone-400">
                    Belum ada produk di katalog.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const margin = Number(p.price) - Number(p.cost);
                  const fallback = getProductFallbackImage(p.name, p.category);
                  return (
                    <tr key={p.id} className="hover:bg-stone-50">
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.image || fallback}
                            onError={(e) => {
                              e.currentTarget.src = fallback;
                            }}
                            referrerPolicy="no-referrer"
                            alt={p.name}
                            className="w-11 h-11 rounded-xl object-cover border border-stone-200 shrink-0"
                          />
                          <div>
                            <p className="font-bold text-stone-900 text-xs sm:text-sm">{p.name}</p>
                            <p className="text-[11px] text-stone-400">
                              Laba: {formatRupiah(margin)} · {(p.bom || []).length} bahan BOM
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-600">{p.category}</td>
                      <td className="py-3 px-4 text-right text-xs text-stone-600">
                        {formatRupiah(p.cost)}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-bold text-stone-900">
                        {formatRupiah(p.price)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`text-xs font-bold ${
                            p.stock > 5 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {p.stock}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap space-x-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenBOMModal(p)}
                          className="text-xs font-semibold text-bakery-700 hover:underline"
                        >
                          Resep
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProductModal(p)}
                          className="text-xs font-semibold text-stone-600 hover:text-stone-900"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(p)}
                          aria-label={`Hapus produk ${p.name}`}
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
    </div>
  );
};
