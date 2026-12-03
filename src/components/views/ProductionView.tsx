import React, { useEffect, useState } from 'react';
import type { Ingredient, PreOrder, Product, ProductionBatch } from '../../types/erp';
import {
  calculateBOMCost,
  getPOProductionProgress,
  previewProductionMaterials,
} from '../../utils/erpLogic';
import { formatDate, formatRupiah, getProductFallbackImage } from '../../utils/format';

interface ProductionViewProps {
  products: Product[];
  ingredients: Ingredient[];
  preorders: PreOrder[];
  productions: ProductionBatch[];
  isMobileMode: boolean;
  onExecuteProduction: (params: {
    productId: string;
    qty: number;
    poId: string;
    note: string;
    autoUpdatePOStatus: boolean;
  }) => boolean;
  onRollbackProduction: (batchId: string) => void;
  onMarkPOReady: (poId: string) => void;
  onOpenBOMModal: (product: Product) => void;
  onNotify: (msg: string, type: 'error' | 'info' | 'success') => void;
}

export const ProductionView: React.FC<ProductionViewProps> = ({
  products,
  ingredients,
  preorders,
  productions,
  isMobileMode,
  onExecuteProduction,
  onRollbackProduction,
  onMarkPOReady,
  onOpenBOMModal,
  onNotify,
}) => {
  const [selectedPoId, setSelectedPoId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id || '');
  const [qty, setQty] = useState('10');
  const [note, setNote] = useState('');
  const [autoUpdatePOStatus, setAutoUpdatePOStatus] = useState(true);

  const activePOs = preorders.filter((p) => ['Menunggu', 'Diproses'].includes(p.status));

  useEffect(() => {
    if (!products.some((p) => p.id === selectedProductId) && products[0]) {
      setSelectedProductId(products[0].id);
    }
    if (selectedPoId && !activePOs.some((po) => po.id === selectedPoId)) {
      setSelectedPoId('');
    }
  }, [products, selectedProductId, activePOs, selectedPoId]);

  const selectedPO = activePOs.find((p) => p.id === selectedPoId);
  const selectedProduct = products.find((p) => p.id === selectedProductId);
  const numericQty = Math.max(1, Number(qty) || 1);
  const preview = previewProductionMaterials(selectedProduct, numericQty, ingredients);

  const handlePickPOItem = (po: PreOrder, productId: string, itemQty: number) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) {
      onNotify('Produk pada PO tidak ditemukan di katalog.', 'error');
      return;
    }
    setSelectedPoId(po.id);
    setSelectedProductId(productId);
    setQty(String(itemQty));
    setNote(`Produksi PO ${po.id} (${po.customer})`);
    onNotify(`Form diisi: ${itemQty} pcs ${prod.name} untuk ${po.id}.`, 'info');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onExecuteProduction({
      productId: selectedProductId,
      qty: numericQty,
      poId: selectedPoId,
      note,
      autoUpdatePOStatus,
    });
    if (ok) {
      setNote('');
    }
  };

  return (
    <div className="space-y-5">
      <div className={`grid gap-5 ${isMobileMode ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'}`}>
        {/* Left: Batch Execution Form */}
        <div
          className={`${
            isMobileMode ? '' : 'lg:col-span-7'
          } bg-white rounded-2xl border border-stone-200/80 p-5 space-y-4`}
        >
          <div>
            <h3 className="font-bold text-stone-900 text-base">Jalankan Batch Produksi (BOM)</h3>
            <p className="text-xs text-stone-500">
              Pilih Pre-Order (PO) atau produksi etalase. Stok bahan baku otomatis terpotong dan
              stok produk bertambah.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-bakery-50/80 border border-bakery-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="prod-run-po"
                  className="block text-xs font-bold text-bakery-900"
                >
                  Tautkan ke Pre-Order (PO) — Opsional
                </label>
                <span className="text-[11px] font-semibold text-bakery-700">
                  Auto-isi item PO
                </span>
              </div>

              <select
                id="prod-run-po"
                value={selectedPoId}
                onChange={(e) => setSelectedPoId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-bakery-200 bg-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-bakery-500"
              >
                <option value="">-- Produksi Stok Etalase (Tanpa PO) --</option>
                {activePOs.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.id} — {po.customer} (Ambil: {po.dueDate} · {po.status})
                  </option>
                ))}
              </select>

              {selectedPO && (
                <div className="bg-white rounded-xl border border-bakery-200 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] border-b border-stone-100 pb-1.5">
                    <span className="font-bold text-stone-800 truncate">
                      {selectedPO.id} · {selectedPO.customer}
                    </span>
                    <span className="text-bakery-700 font-semibold shrink-0">
                      Ambil: {selectedPO.dueDate}
                    </span>
                  </div>

                  {selectedPO.note && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg">
                      Catatan: {selectedPO.note}
                    </p>
                  )}

                  {(() => {
                    const { producedByProduct, allDone } = getPOProductionProgress(
                      selectedPO,
                      productions
                    );
                    return (
                      <>
                        <div className="space-y-1.5">
                          {selectedPO.items.map((it) => {
                            const prodObj = products.find((p) => p.id === it.id);
                            const fallback = getProductFallbackImage(
                              it.name,
                              prodObj?.category
                            );
                            const doneQty = producedByProduct[it.id] || 0;
                            const remainQty = Math.max(0, Number(it.qty) - doneQty);
                            return (
                              <div
                                key={it.id}
                                className="flex items-center justify-between gap-2 text-xs bg-stone-50 rounded-lg px-2.5 py-1.5"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <img
                                    src={prodObj?.image || fallback}
                                    onError={(e) => {
                                      e.currentTarget.src = fallback;
                                    }}
                                    referrerPolicy="no-referrer"
                                    alt={it.name}
                                    className="w-8 h-8 rounded-lg object-cover border border-stone-200 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-semibold text-stone-800 truncate">
                                      {it.name}
                                    </p>
                                    <p
                                      className={`text-[10px] tabular-nums ${
                                        remainQty === 0
                                          ? 'text-emerald-700 font-bold'
                                          : 'text-stone-500'
                                      }`}
                                    >
                                      Pesanan: {it.qty} · Jadi: {doneQty}{' '}
                                      {remainQty === 0 ? '· Selesai' : `(Sisa: ${remainQty})`}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePickPOItem(
                                      selectedPO,
                                      it.id,
                                      remainQty > 0 ? remainQty : it.qty
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-bakery-600 hover:bg-bakery-700 text-white text-[11px] font-semibold shrink-0"
                                >
                                  Pilih Buat
                                </button>
                              </div>
                            );
                          })}
                        </div>
                        {allDone && selectedPO.status !== 'Siap Diambil' && (
                          <div className="pt-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => onMarkPOReady(selectedPO.id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                            >
                              Tandai PO Siap Diambil
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

              {selectedPO && (
                <label className="flex items-center gap-2 text-[11px] font-semibold text-bakery-900 cursor-pointer pt-0.5">
                  <input
                    type="checkbox"
                    checked={autoUpdatePOStatus}
                    onChange={(e) => setAutoUpdatePOStatus(e.target.checked)}
                    className="rounded text-bakery-600 focus:ring-bakery-500"
                  />
                  Otomatis ubah status PO menjadi &quot;Diproses&quot; setelah produksi dijalankan
                </label>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <label
                  htmlFor="prod-run-product"
                  className="block text-xs font-semibold text-stone-600 mb-1"
                >
                  Produk yang Diproduksi
                </label>
                <select
                  id="prod-run-product"
                  required
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-bakery-500"
                >
                  {products.length === 0 ? (
                    <option value="">-- Belum ada produk --</option>
                  ) : (
                    products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Stok: {p.stock} pcs)
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="sm:col-span-4">
                <label
                  htmlFor="prod-run-qty"
                  className="block text-xs font-semibold text-stone-600 mb-1"
                >
                  Jumlah (Pcs)
                </label>
                <input
                  id="prod-run-qty"
                  type="number"
                  min="1"
                  required
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-bakery-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="prod-run-note"
                className="block text-xs font-semibold text-stone-600 mb-1"
              >
                Catatan Batch
              </label>
              <input
                id="prod-run-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Misal: Shift Pagi / Pesanan PO Ibu Melati"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs focus:outline-none focus:ring-2 focus:ring-bakery-500"
              />
            </div>

            <div className="bg-stone-50 rounded-xl border border-stone-200 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-800">Kebutuhan Bahan Baku (BOM)</span>
                <span className="text-xs font-bold text-bakery-700 tabular-nums">
                  Est. HPP: {formatRupiah(preview.estimatedCost)}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                {preview.items.length === 0 ? (
                  <p className="text-amber-700 font-medium">
                    Produk ini belum memiliki resep BOM. Atur resep terlebih dahulu agar stok bahan
                    otomatis terpotong.
                  </p>
                ) : (
                  preview.items.map((mat) => (
                    <div
                      key={mat.ingredientId}
                      className="flex items-center justify-between py-1 border-b border-stone-200/60 last:border-0 tabular-nums"
                    >
                      <span className="font-medium text-stone-700">{mat.name}</span>
                      <span
                        className={`font-bold ${
                          mat.sufficient ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        Butuh {mat.need} {mat.unit} (Stok: {mat.stock})
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={!preview.enough || !selectedProduct}
              className={`w-full py-3 rounded-xl font-bold text-sm transition ${
                preview.enough && selectedProduct
                  ? 'bg-bakery-600 hover:bg-bakery-700 text-white shadow-sm'
                  : 'bg-stone-300 text-stone-500 cursor-not-allowed'
              }`}
            >
              Eksekusi Produksi (Potong Bahan & Tambah Stok)
            </button>
          </form>
        </div>

        {/* Right: Active POs & BOM Overview */}
        <div className={`${isMobileMode ? '' : 'lg:col-span-5'} space-y-5`}>
          <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-stone-900 text-sm">List Pre-Order (PO) Aktif</h3>
                <p className="text-[11px] text-stone-500">Klik item PO untuk langsung diproduksi</p>
              </div>
              <span className="text-xs font-bold text-bakery-800 tabular-nums">
                {activePOs.length} PO
              </span>
            </div>
            <div className="divide-y divide-stone-100 max-h-64 overflow-y-auto">
              {activePOs.length === 0 ? (
                <p className="p-5 text-center text-xs text-stone-400">
                  Tidak ada Pre-Order aktif yang menunggu produksi.
                </p>
              ) : (
                activePOs.map((po) => {
                  const { producedByProduct } = getPOProductionProgress(po, productions);
                  return (
                    <div key={po.id} className="p-3.5 space-y-2 hover:bg-stone-50/70 transition">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-stone-900 truncate">
                            {po.id} — {po.customer}
                          </p>
                          <p className="text-[11px] text-bakery-700 font-medium">
                            Ambil: {po.dueDate} · <span className="text-stone-500">{po.status}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedPoId(po.id)}
                          className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-bakery-100 text-stone-700 text-[11px] font-semibold shrink-0"
                        >
                          Pilih
                        </button>
                      </div>
                      <div className="space-y-1">
                        {po.items.map((it) => {
                          const prodObj = products.find((p) => p.id === it.id);
                          const fallback = getProductFallbackImage(it.name, prodObj?.category);
                          const doneQty = producedByProduct[it.id] || 0;
                          const remain = Math.max(0, Number(it.qty) - doneQty);
                          return (
                            <div
                              key={it.id}
                              className="flex items-center justify-between gap-2 text-[11px] bg-stone-50 rounded-lg px-2.5 py-1.5 border border-stone-100"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <img
                                  src={prodObj?.image || fallback}
                                  onError={(e) => {
                                    e.currentTarget.src = fallback;
                                  }}
                                  referrerPolicy="no-referrer"
                                  alt={it.name}
                                  className="w-7 h-7 rounded-md object-cover border border-stone-200 shrink-0"
                                />
                                <span className="text-stone-700 truncate tabular-nums">
                                  {it.name} <strong>({it.qty}x)</strong>
                                  {doneQty > 0 && (
                                    <span className="text-emerald-700 font-semibold">
                                      {' '}
                                      · {doneQty} jadi
                                    </span>
                                  )}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handlePickPOItem(po, it.id, remain > 0 ? remain : it.qty)
                                }
                                className="text-bakery-700 hover:text-bakery-900 font-bold shrink-0"
                              >
                                Buat &rarr;
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-100">
              <h3 className="font-bold text-stone-900 text-sm">Daftar Resep (BOM)</h3>
              <p className="text-[11px] text-stone-500">Atur takaran bahan baku per 1 pcs produk</p>
            </div>
            <div className="divide-y divide-stone-100 max-h-64 overflow-y-auto">
              {products.map((p) => {
                const bom = p.bom || [];
                const bomHpp = calculateBOMCost(bom, ingredients);
                const fallback = getProductFallbackImage(p.name, p.category);
                return (
                  <div
                    key={p.id}
                    className="px-4 py-3 flex items-center justify-between gap-2.5 hover:bg-stone-50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={p.image || fallback}
                        onError={(e) => {
                          e.currentTarget.src = fallback;
                        }}
                        referrerPolicy="no-referrer"
                        alt={p.name}
                        className="w-9 h-9 rounded-lg object-cover border border-stone-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-stone-900 truncate">{p.name}</p>
                        <p className="text-[11px] text-stone-500 tabular-nums">
                          {bom.length > 0
                            ? `${bom.length} bahan · HPP: ${formatRupiah(bomHpp)}`
                            : 'Belum ada resep'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenBOMModal(p)}
                      className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-bakery-100 text-stone-700 text-[11px] font-semibold shrink-0"
                    >
                      Atur
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Riwayat Produksi */}
      <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-100">
          <h3 className="font-bold text-stone-900 text-sm">Riwayat Batch Produksi</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50 text-[11px] text-stone-500 border-b border-stone-200">
                <th className="py-3 px-4 font-semibold">Batch & Waktu</th>
                <th className="py-3 px-4 font-semibold">Produk & Ref. PO</th>
                <th className="py-3 px-4 font-semibold text-center">Hasil</th>
                <th className="py-3 px-4 font-semibold">Bahan Terpakai</th>
                <th className="py-3 px-4 font-semibold text-right">Total HPP</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {productions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-stone-400">
                    Belum ada riwayat batch produksi.
                  </td>
                </tr>
              ) : (
                productions.map((b) => (
                  <tr key={b.id} className="hover:bg-stone-50">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-bold text-xs text-stone-900">{b.id}</p>
                      <p className="text-[11px] text-stone-400">{formatDate(b.date)}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-xs text-stone-900">
                        {b.productName}
                        {b.poId ? ` · ${b.poId}` : ''}
                      </p>
                      <p className="text-[11px] text-stone-500">{b.note || '-'}</p>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="font-bold text-xs text-emerald-700">+{b.qty} pcs</span>
                    </td>
                    <td className="py-3 px-4 text-[11px] text-stone-600">
                      {(b.materialsUsed || [])
                        .map((m) => `${m.name} (${m.qty} ${m.unit})`)
                        .join(', ') || '-'}
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-bold text-stone-900 whitespace-nowrap">
                      {formatRupiah(b.totalCost)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onRollbackProduction(b.id)}
                        className="text-xs font-semibold text-rose-600 hover:underline"
                      >
                        Batalkan
                      </button>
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
