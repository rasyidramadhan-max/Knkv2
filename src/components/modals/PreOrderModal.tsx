import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { OrderLineItem, PaymentMethod, Product } from '../../types/erp';
import { calculatePOTotals } from '../../utils/erpLogic';
import { formatRupiah } from '../../utils/format';

interface PreOrderModalProps {
  isOpen: boolean;
  products: Product[];
  onClose: () => void;
  onSave: (payload: {
    customer: string;
    phone: string;
    dueDate: string;
    note: string;
    items: OrderLineItem[];
    discount: number;
    dp: number;
    dpMethod: PaymentMethod;
  }) => void;
  onNotify: (msg: string, type: 'error' | 'info' | 'success') => void;
}

export const PreOrderModal: React.FC<PreOrderModalProps> = ({
  isOpen,
  products,
  onClose,
  onSave,
  onNotify,
}) => {
  const [customer, setCustomer] = useState('');
  const [phone, setPhone] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [qtyInput, setQtyInput] = useState('1');
  const [items, setItems] = useState<OrderLineItem[]>([]);
  const [discount, setDiscount] = useState('0');
  const [dp, setDp] = useState('0');
  const [dpMethod, setDpMethod] = useState<PaymentMethod>('Transfer');

  useEffect(() => {
    if (isOpen) {
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      setCustomer('');
      setPhone('');
      setDueDate(tomorrow);
      setNote('');
      setSelectedProdId(products[0]?.id || '');
      setQtyInput('1');
      setItems([]);
      setDiscount('0');
      setDp('0');
      setDpMethod('Transfer');
    }
  }, [isOpen, products]);

  if (!isOpen) return null;

  const totals = calculatePOTotals(items, Number(discount) || 0, Number(dp) || 0);

  const handleAddItem = () => {
    const prod = products.find((p) => p.id === selectedProdId);
    const qty = Math.max(1, Math.floor(Number(qtyInput) || 1));
    if (!prod) return;
    setItems((prev) => {
      const existing = prev.find((x) => x.id === prod.id);
      if (existing) {
        return prev.map((x) => (x.id === prod.id ? { ...x, qty: x.qty + qty } : x));
      }
      return [...prev, { id: prod.id, name: prod.name, price: Number(prod.price), qty }];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      onNotify('Tambahkan minimal 1 item PO!', 'error');
      return;
    }
    onSave({
      customer: customer.trim(),
      phone: phone.trim(),
      dueDate,
      note: note.trim(),
      items,
      discount: totals.discount,
      dp: totals.dp,
      dpMethod,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="po-modal-title"
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-stone-200">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <h3 id="po-modal-title" className="font-bold text-stone-900 text-base">
            Buat Pre-Order (PO) Baru
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal Pre-Order"
            className="p-1 rounded-lg text-stone-400 hover:text-stone-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="po-customer" className="block text-xs font-semibold text-stone-600 mb-1">
                Nama Pelanggan
              </label>
              <input
                id="po-customer"
                type="text"
                required
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs"
              />
            </div>
            <div>
              <label htmlFor="po-phone" className="block text-xs font-semibold text-stone-600 mb-1">
                No. HP / WhatsApp
              </label>
              <input
                id="po-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812..."
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="po-due-date" className="block text-xs font-semibold text-stone-600 mb-1">
                Tanggal Ambil / Kirim
              </label>
              <input
                id="po-due-date"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs"
              />
            </div>
            <div>
              <label htmlFor="po-note" className="block text-xs font-semibold text-stone-600 mb-1">
                Catatan Pesanan
              </label>
              <input
                id="po-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Box pita / ucapan..."
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs"
              />
            </div>
          </div>

          <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-2">
            <p className="text-[11px] font-bold text-stone-700">Item Pesanan</p>
            <div className="grid grid-cols-12 gap-2">
              <select
                aria-label="Pilih produk untuk PO"
                value={selectedProdId}
                onChange={(e) => setSelectedProdId(e.target.value)}
                className="col-span-7 px-2.5 py-2 rounded-xl border border-stone-200 bg-white text-xs"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatRupiah(p.price)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                aria-label="Jumlah item PO"
                value={qtyInput}
                onChange={(e) => setQtyInput(e.target.value)}
                className="col-span-2 px-2.5 py-2 rounded-xl border border-stone-200 text-xs text-center tabular-nums"
              />
              <button
                type="button"
                onClick={handleAddItem}
                className="col-span-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold"
              >
                + Item
              </button>
            </div>

            <div className="divide-y divide-stone-200 text-xs">
              {items.length === 0 ? (
                <p className="py-2 text-center text-stone-400">Belum ada item dipilih</p>
              ) : (
                items.map((it, idx) => (
                  <div key={it.id} className="py-1.5 flex items-center justify-between">
                    <span>
                      {it.name} <strong>x{it.qty}</strong>
                    </span>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="font-semibold">{formatRupiah(it.price * it.qty)}</span>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Hapus ${it.name}`}
                        className="text-rose-600 font-bold"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="po-discount" className="block text-xs font-semibold text-stone-600 mb-1">
                Diskon (Rp)
              </label>
              <input
                id="po-discount"
                type="number"
                min="0"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="po-dp" className="block text-xs font-semibold text-stone-600 mb-1">
                DP Awal (Rp)
              </label>
              <input
                id="po-dp"
                type="number"
                min="0"
                value={dp}
                onChange={(e) => setDp(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="po-dp-method" className="block text-xs font-semibold text-stone-600 mb-1">
                Metode DP
              </label>
              <select
                id="po-dp-method"
                value={dpMethod}
                onChange={(e) => setDpMethod(e.target.value as PaymentMethod)}
                className="w-full px-2.5 py-2 rounded-xl border border-stone-200 bg-white text-xs"
              >
                <option value="Transfer">Transfer</option>
                <option value="QRIS">QRIS</option>
                <option value="Tunai">Tunai</option>
              </select>
            </div>
          </div>

          <div className="bg-bakery-50 p-3 rounded-xl flex items-center justify-between text-xs tabular-nums">
            <span>
              Total PO: <strong>{formatRupiah(totals.total)}</strong>
            </span>
            <span className="text-rose-700">
              Sisa: <strong>{formatRupiah(totals.remaining)}</strong>
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-600"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-bakery-600 hover:bg-bakery-700 text-white text-xs font-semibold"
            >
              Simpan Pre-Order
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
