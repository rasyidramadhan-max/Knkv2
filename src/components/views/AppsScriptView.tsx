import React, { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Copy } from 'lucide-react';
import { APPS_SCRIPT_CODE } from '../../data/appsScriptCode';

interface AppsScriptViewProps {
  gasUrl: string;
  autoSync: boolean;
  isSyncing: boolean;
  isMobileMode: boolean;
  onSaveConfig: (url: string, autoSync: boolean) => void;
  onSync: (mode: 'push' | 'pull') => void;
  onResetDemo: () => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const AppsScriptView: React.FC<AppsScriptViewProps> = ({
  gasUrl,
  autoSync,
  isSyncing,
  isMobileMode,
  onSaveConfig,
  onSync,
  onResetDemo,
  onNotify,
}) => {
  const [urlInput, setUrlInput] = useState(gasUrl);
  const [autoToggle, setAutoToggle] = useState(autoSync);

  useEffect(() => {
    setUrlInput(gasUrl);
    setAutoToggle(autoSync);
  }, [gasUrl, autoSync]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
      onNotify('Kode Code.gs berhasil disalin!', 'success');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = APPS_SCRIPT_CODE;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      onNotify('Kode Code.gs berhasil disalin!', 'success');
    }
  };

  return (
    <div className={`grid gap-5 ${isMobileMode ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'}`}>
      <div className="bg-white rounded-2xl border border-stone-200/80 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-stone-900 text-sm">Koneksi Web App Google Sheets</h3>
          <span
            className={`text-xs font-bold ${
              gasUrl ? 'text-emerald-700' : 'text-stone-500'
            }`}
          >
            {gasUrl ? 'Terhubung' : 'Belum Terhubung'}
          </span>
        </div>

        <div className="space-y-2">
          <label htmlFor="gas-url-input" className="block text-xs font-semibold text-stone-600">
            URL Deployment Web App (<code className="font-mono">.../exec</code>)
          </label>
          <input
            id="gas-url-input"
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs focus:outline-none focus:ring-2 focus:ring-bakery-500"
          />
          <label className="flex items-center gap-2 text-xs text-stone-600 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={autoToggle}
              onChange={(e) => {
                const next = e.target.checked;
                setAutoToggle(next);
                onSaveConfig(urlInput.trim(), next);
              }}
              className="rounded text-bakery-600"
            />
            Auto-Sync otomatis ke Google Sheets setiap ada perubahan data
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onSaveConfig(urlInput.trim(), autoToggle)}
            className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold"
          >
            Simpan URL
          </button>
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => onSync('push')}
            className="px-4 py-2 rounded-xl bg-bakery-600 hover:bg-bakery-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowUpFromLine className="w-3.5 h-3.5" />
            <span>Push ke Sheets</span>
          </button>
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => onSync('pull')}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>Pull dari Sheets</span>
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-bakery-50 border border-bakery-200 text-xs text-bakery-900 leading-relaxed">
          <strong>Otomatisasi 8 Tab Sheet:</strong> Script otomatis membuat tab{' '}
          <code className="font-mono">Produk</code>, <code className="font-mono">BahanBaku</code>,{' '}
          <code className="font-mono">NotaPembelian</code>,{' '}
          <code className="font-mono">Produksi</code>, <code className="font-mono">PreOrder</code>,{' '}
          <code className="font-mono">TransaksiPOS</code>,{' '}
          <code className="font-mono">ArusKas</code>, dan <code className="font-mono">Aset</code>.
        </div>

        <div className="pt-3 border-t border-stone-100 flex justify-between items-center gap-2">
          <span className="text-xs text-stone-500">Ingin mengulang data contoh awal?</span>
          <button
            type="button"
            onClick={onResetDemo}
            className="text-xs font-semibold text-rose-600 hover:underline"
          >
            Reset Data Demo
          </button>
        </div>
      </div>

      <div className="bg-stone-900 rounded-2xl border border-stone-800 p-5 flex flex-col space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-white text-sm">Kode Google Apps Script (Code.gs)</h3>
            <p className="text-[11px] text-stone-400">
              Salin ke Extensions &rarr; Apps Script di Google Sheets Anda
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="px-3.5 py-1.5 rounded-xl bg-bakery-600 hover:bg-bakery-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Salin Kode</span>
          </button>
        </div>
        <pre className="flex-1 bg-stone-950 text-emerald-300 text-[11px] p-3.5 rounded-xl overflow-auto max-h-80 font-mono leading-relaxed">
          {APPS_SCRIPT_CODE}
        </pre>
      </div>
    </div>
  );
};
