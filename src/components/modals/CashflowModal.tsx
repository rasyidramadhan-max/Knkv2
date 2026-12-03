import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { CashflowType } from '../../types/erp';

interface CashflowModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: {
    type: CashflowType;
    category: string;
    amount: number;
    note: string;
  }) => void;
}

export const CashflowModal: React.FC<CashflowModalProps> = ({ isOpen, onClose, onSave }) => {
  const [type, setType] = useState<CashflowType>('keluar');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      setType('keluar');
      setCategory('');
      setAmount('');
      setNote('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (num <= 0) return;
    onSave({
      type,
      category: category.trim(),
      amount: num,
      note: note.trim(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cf-modal-title"
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 border border-stone-200">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <h3 id="cf-modal-title" className="font-bold text-stone-900 text-base">
            Catat Arus Kas Manual
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal arus kas"
            className="p-1 rounded-lg text-stone-400 hover:text-stone-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cf-type" className="block text-xs font-semibold text-stone-600 mb-1">
                Jenis
              </label>
              <select
                id="cf-type"
                value={type}
                onChange={(e) => setType(e.target.value as CashflowType)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs"
              >
                <option value="keluar">Uang Keluar</option>
                <option value="masuk">Uang Masuk</option>
              </select>
            </div>
            <div>
              <label htmlFor="cf-category" className="block text-xs font-semibold text-stone-600 mb-1">
                Kategori
              </label>
              <input
                id="cf-category"
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Listrik / Gas / Modal"
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cf-amount" className="block text-xs font-semibold text-stone-600 mb-1">
              Nominal (Rp)
            </label>
            <input
              id="cf-amount"
              type="number"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-sm font-bold tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="cf-note" className="block text-xs font-semibold text-stone-600 mb-1">
              Keterangan
            </label>
            <input
              id="cf-note"
              type="text"
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Rincian transaksi..."
              className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-xs"
            />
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
              Simpan Mutasi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
