import React from 'react';
import {
  Building2,
  CalendarDays,
  Flame,
  LayoutGrid,
  ShoppingCart,
} from 'lucide-react';
import type { TabId } from '../../types/erp';

interface MobileNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onOpenBrandModal: () => void;
  isMobileMode: boolean;
}

const QUICK_TABS: Array<{ id: TabId; label: string }> = [
  { id: 'products', label: 'Produk' },
  { id: 'ingredients', label: 'Bahan & Nota' },
  { id: 'settlement', label: 'Pelunasan PO' },
  { id: 'cashflow', label: 'Arus Kas' },
  { id: 'assets', label: 'Aset' },
  { id: 'appscript', label: 'Sheets' },
];

const BOTTOM_TABS: Array<{
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Beranda', icon: LayoutGrid },
  { id: 'pos', label: 'Kasir', icon: ShoppingCart },
  { id: 'preorder', label: 'PO', icon: CalendarDays },
  { id: 'production', label: 'Produksi', icon: Flame },
  { id: 'assets', label: 'Aset', icon: Building2 },
];

export const MobileQuickStrip: React.FC<MobileNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenBrandModal,
  isMobileMode,
}) => {
  return (
    <div
      className={`${
        isMobileMode ? 'flex' : 'flex lg:hidden'
      } bg-white border-b border-stone-200 px-3 py-2 items-center gap-1.5 overflow-x-auto pr-4`}
    >
      {QUICK_TABS.map((item) => {
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition ${
              active
                ? 'bg-bakery-600 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {item.label}
          </button>
        );
      })}
      <button
        type="button"
        onClick={onOpenBrandModal}
        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-bakery-100 text-bakery-800 whitespace-nowrap shrink-0"
      >
        Toko & Logo
      </button>
    </div>
  );
};

export const MobileBottomNav: React.FC<Omit<MobileNavProps, 'onOpenBrandModal'>> = ({
  activeTab,
  onSelectTab,
  isMobileMode,
}) => {
  return (
    <nav
      aria-label="Navigasi seluler"
      className={`${
        isMobileMode ? 'flex max-w-[430px] mx-auto' : 'flex lg:hidden'
      } fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-stone-200 px-2 py-1.5 items-center justify-around shadow-lg`}
    >
      {BOTTOM_TABS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            aria-current={active ? 'page' : undefined}
            className={`flex flex-col items-center justify-center py-1.5 px-2.5 rounded-xl text-[10px] font-semibold transition ${
              active ? 'text-bakery-700 bg-bakery-50' : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <Icon className="w-4 h-4 mb-0.5" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
