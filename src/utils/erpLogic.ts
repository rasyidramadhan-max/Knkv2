import type {
  AppState,
  Asset,
  BOMItem,
  CashflowEntry,
  Ingredient,
  MaterialUsed,
  OrderLineItem,
  PreOrder,
  Product,
  ProductionBatch,
  PurchaseItem,
  PurchaseNota,
  Sale,
} from '../types/erp';

export function calculateBOMCost(bom: BOMItem[] | undefined, ingredients: Ingredient[]): number {
  return (bom || []).reduce((acc, item) => {
    const ing = ingredients.find((i) => i.id === item.ingredientId);
    return acc + (ing ? Number(ing.costPerUnit) * Number(item.qty) : 0);
  }, 0);
}

export function calculateCartTotals(
  items: OrderLineItem[],
  discountInput: number,
  cashReceived: number
): { subtotal: number; discount: number; total: number; change: number } {
  const subtotal = items.reduce((sum, item) => sum + Number(item.price) * Number(item.qty), 0);
  const discount = Math.max(0, Number(discountInput) || 0);
  const total = Math.max(0, subtotal - discount);
  const received = Math.max(0, Number(cashReceived) || 0);
  const change = Math.max(0, received - total);
  return { subtotal, discount, total, change };
}

export function calculatePOTotals(
  items: OrderLineItem[],
  discountInput: number,
  dpInput: number
): { subtotal: number; discount: number; total: number; dp: number; remaining: number } {
  const subtotal = items.reduce((sum, item) => sum + Number(item.price) * Number(item.qty), 0);
  const discount = Math.max(0, Number(discountInput) || 0);
  const total = Math.max(0, subtotal - discount);
  const dp = Math.min(total, Math.max(0, Number(dpInput) || 0));
  const remaining = Math.max(0, total - dp);
  return { subtotal, discount, total, dp, remaining };
}

export interface ProductionPreviewItem {
  ingredientId: string;
  name: string;
  unit: string;
  need: number;
  stock: number;
  sufficient: boolean;
  cost: number;
}

export function previewProductionMaterials(
  product: Product | undefined,
  qty: number,
  ingredients: Ingredient[]
): {
  items: ProductionPreviewItem[];
  enough: boolean;
  estimatedCost: number;
} {
  const safeQty = Math.max(1, Number(qty) || 1);
  if (!product || !product.bom || product.bom.length === 0) {
    return {
      items: [],
      enough: Boolean(product),
      estimatedCost: (product ? Number(product.cost) : 0) * safeQty,
    };
  }

  let enough = true;
  let estimatedCost = 0;
  const items: ProductionPreviewItem[] = [];

  for (const bomItem of product.bom) {
    const ing = ingredients.find((i) => i.id === bomItem.ingredientId);
    if (!ing) continue;
    const need = Number((Number(bomItem.qty) * safeQty).toFixed(4));
    const sufficient = Number(ing.stock) >= need;
    if (!sufficient) enough = false;
    const cost = need * Number(ing.costPerUnit);
    estimatedCost += cost;
    items.push({
      ingredientId: ing.id,
      name: ing.name,
      unit: ing.unit,
      need,
      stock: Number(ing.stock),
      sufficient,
      cost,
    });
  }

  return { items, enough, estimatedCost };
}

export function executeProductionBatch(
  state: AppState,
  params: {
    productId: string;
    qty: number;
    poId?: string;
    note?: string;
    autoUpdatePOStatus?: boolean;
    nowIso?: string;
    batchId?: string;
  }
): { ok: true; nextState: AppState; batch: ProductionBatch } | { ok: false; error: string } {
  const product = state.products.find((p) => p.id === params.productId);
  if (!product) {
    return { ok: false, error: 'Produk tidak ditemukan.' };
  }

  const safeQty = Math.max(1, Math.floor(Number(params.qty) || 0));
  const preview = previewProductionMaterials(product, safeQty, state.ingredients);

  for (const mat of preview.items) {
    if (!mat.sufficient) {
      return { ok: false, error: `Stok ${mat.name} tidak cukup!` };
    }
  }

  const materialsUsed: MaterialUsed[] = preview.items.map((m) => ({
    ingredientId: m.ingredientId,
    name: m.name,
    unit: m.unit,
    qty: m.need,
  }));

  const totalCost =
    preview.items.length > 0 ? Math.round(preview.estimatedCost) : Number(product.cost) * safeQty;

  const nowIso = params.nowIso || new Date().toISOString();
  const batchId = params.batchId || 'BCH-' + Date.now().toString().slice(-5);
  const poId = params.poId || '';
  const note =
    (params.note || '').trim() || (poId ? `Produksi untuk ${poId}` : 'Produksi Harian');

  const batch: ProductionBatch = {
    id: batchId,
    date: nowIso,
    productId: product.id,
    productName: product.name,
    poId,
    qty: safeQty,
    totalCost,
    note,
    materialsUsed,
  };

  const nextIngredients = state.ingredients.map((ing) => {
    const used = materialsUsed.find((m) => m.ingredientId === ing.id);
    if (!used) return ing;
    return {
      ...ing,
      stock: Number((Number(ing.stock) - used.qty).toFixed(4)),
    };
  });

  const nextProducts = state.products.map((p) =>
    p.id === product.id ? { ...p, stock: Number(p.stock) + safeQty } : p
  );

  const nextPreorders = state.preorders.map((po) => {
    if (poId && params.autoUpdatePOStatus && po.id === poId && po.status === 'Menunggu') {
      return { ...po, status: 'Diproses' };
    }
    return po;
  });

  return {
    ok: true,
    batch,
    nextState: {
      ...state,
      ingredients: nextIngredients,
      products: nextProducts,
      preorders: nextPreorders,
      productions: [batch, ...state.productions],
    },
  };
}

export function rollbackProductionBatch(state: AppState, batchId: string): AppState {
  const target = state.productions.find((b) => b.id === batchId);
  if (!target) return state;

  const nextIngredients = state.ingredients.map((ing) => {
    const used = (target.materialsUsed || []).find((m) => m.ingredientId === ing.id);
    if (!used) return ing;
    return {
      ...ing,
      stock: Number((Number(ing.stock) + Number(used.qty)).toFixed(4)),
    };
  });

  const nextProducts = state.products.map((p) =>
    p.id === target.productId
      ? { ...p, stock: Math.max(0, Number(p.stock) - Number(target.qty)) }
      : p
  );

  return {
    ...state,
    ingredients: nextIngredients,
    products: nextProducts,
    productions: state.productions.filter((b) => b.id !== batchId),
  };
}

export function applyPOPayment(
  state: AppState,
  params: {
    poId: string;
    amount: number;
    method: string;
    nowIso?: string;
    cashflowId?: string;
  }
): { ok: true; nextState: AppState; isLunas: boolean } | { ok: false; error: string } {
  const po = state.preorders.find((p) => p.id === params.poId);
  const amount = Number(params.amount);
  if (!po || amount <= 0) {
    return { ok: false, error: 'Nominal pembayaran tidak valid.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextPaid = Number(po.paidAmount) + amount;
  const isLunas = nextPaid >= Number(po.total);

  const nextPreorders = state.preorders.map((item) => {
    if (item.id !== po.id) return item;
    return {
      ...item,
      paidAmount: nextPaid,
      payments: [
        ...(item.payments || []),
        {
          date: nowIso,
          amount,
          method: params.method,
          type: isLunas ? 'Pelunasan' : 'Cicilan',
        },
      ],
    };
  });

  const cfEntry: CashflowEntry = {
    id: params.cashflowId || 'CF-' + Date.now().toString().slice(-6),
    date: nowIso,
    type: 'masuk',
    category: 'Pelunasan Pre-Order',
    note: `${isLunas ? 'Pelunasan' : 'Cicilan'} #${po.id} (${po.customer} - ${params.method})`,
    amount,
  };

  return {
    ok: true,
    isLunas,
    nextState: {
      ...state,
      preorders: nextPreorders,
      cashflow: [cfEntry, ...state.cashflow],
    },
  };
}

export function checkoutCart(
  state: AppState,
  params: {
    items: OrderLineItem[];
    customer: string;
    payment: string;
    discount: number;
    cashReceived?: number;
    nowIso?: string;
    invId?: string;
    cashflowId?: string;
  }
): { ok: true; nextState: AppState; sale: Sale } | { ok: false; error: string } {
  if (params.items.length === 0) {
    return { ok: false, error: 'Keranjang masih kosong!' };
  }

  const { subtotal, discount, total } = calculateCartTotals(
    params.items,
    params.discount,
    params.cashReceived || 0
  );

  if (params.payment === 'Tunai') {
    const received = Number(params.cashReceived) || 0;
    if (received > 0 && received < total) {
      return { ok: false, error: 'Uang diterima kurang dari total bayar!' };
    }
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const invId = params.invId || 'INV-' + Date.now().toString().slice(-5);
  const customer = params.customer.trim() || 'Pelanggan Umum';

  const sale: Sale = {
    id: invId,
    date: nowIso,
    customer,
    payment: params.payment,
    subtotal,
    discount,
    total,
    items: params.items.map((it) => ({ ...it })),
  };

  const nextProducts = state.products.map((prod) => {
    const sold = params.items.find((it) => it.id === prod.id);
    if (!sold) return prod;
    return {
      ...prod,
      stock: Math.max(0, Number(prod.stock) - Number(sold.qty)),
    };
  });

  const cfEntry: CashflowEntry = {
    id: params.cashflowId || 'CF-' + Date.now().toString().slice(-6),
    date: nowIso,
    type: 'masuk',
    category: 'Penjualan POS',
    note: `Penjualan #${invId} (${customer} - ${params.payment})`,
    amount: total,
  };

  return {
    ok: true,
    sale,
    nextState: {
      ...state,
      products: nextProducts,
      sales: [sale, ...state.sales],
      cashflow: [cfEntry, ...state.cashflow],
    },
  };
}

export function applyPurchaseNota(
  state: AppState,
  params: {
    notaNo: string;
    date: string;
    supplier: string;
    extraFee: number;
    items: PurchaseItem[];
    updatePrice: boolean;
    recordCashflow: boolean;
    nowIso?: string;
    cashflowId?: string;
  }
): { ok: true; nextState: AppState; nota: PurchaseNota } | { ok: false; error: string } {
  if (params.items.length === 0) {
    return { ok: false, error: 'Tambahkan minimal 1 item pada nota!' };
  }

  const extraFee = Math.max(0, Number(params.extraFee) || 0);
  const grandTotal =
    params.items.reduce((sum, item) => sum + Number(item.actualTotal), 0) + extraFee;

  const nota: PurchaseNota = {
    id: params.notaNo.trim(),
    date: params.date,
    supplier: params.supplier.trim(),
    extraFee,
    total: grandTotal,
    items: params.items.map((it) => ({ ...it })),
  };

  const nextIngredients = state.ingredients.map((ing) => {
    const bought = params.items.filter((it) => it.ingredientId === ing.id);
    if (bought.length === 0) return ing;
    const totalQty = bought.reduce((acc, b) => acc + Number(b.qty), 0);
    const lastCost = bought[bought.length - 1].unitCost;
    return {
      ...ing,
      stock: Number((Number(ing.stock) + totalQty).toFixed(4)),
      costPerUnit: params.updatePrice ? lastCost : ing.costPerUnit,
    };
  });

  const nextCashflow =
    params.recordCashflow && grandTotal > 0
      ? [
          {
            id: params.cashflowId || 'CF-' + Date.now().toString().slice(-6),
            date: params.nowIso || new Date().toISOString(),
            type: 'keluar' as const,
            category: 'Belanja Bahan Baku',
            note: `Nota #${nota.id} (${nota.supplier}) - ${params.items.length} item`,
            amount: grandTotal,
          },
          ...state.cashflow,
        ]
      : state.cashflow;

  return {
    ok: true,
    nota,
    nextState: {
      ...state,
      ingredients: nextIngredients,
      purchases: [nota, ...state.purchases],
      cashflow: nextCashflow,
    },
  };
}

export function computeDashboardMetrics(state: AppState) {
  const cashIn = state.cashflow
    .filter((c) => c.type === 'masuk')
    .reduce((sum, c) => sum + Number(c.amount), 0);
  const cashOut = state.cashflow
    .filter((c) => c.type === 'keluar')
    .reduce((sum, c) => sum + Number(c.amount), 0);
  const unpaidPOs = state.preorders.filter(
    (p) => p.status !== 'Dibatalkan' && Number(p.total) - Number(p.paidAmount) > 0
  );
  const totalReceivable = unpaidPOs.reduce(
    (sum, p) => sum + (Number(p.total) - Number(p.paidAmount)),
    0
  );
  const totalAssetValue = (state.assets || []).reduce(
    (sum, a) => sum + Number(a.price) * Number(a.qty),
    0
  );
  const lowStockIngredients = state.ingredients.filter(
    (i) => Number(i.stock) <= Number(i.minStock)
  );

  return {
    cashIn,
    cashOut,
    netCash: cashIn - cashOut,
    unpaidPOCount: unpaidPOs.length,
    totalReceivable,
    totalAssetValue,
    lowStockIngredients,
  };
}

export function computeAssetMetrics(assets: Asset[]) {
  const totalValue = assets.reduce((acc, a) => acc + Number(a.price) * Number(a.qty), 0);
  const totalUnits = assets.reduce((acc, a) => acc + Number(a.qty), 0);
  const goodUnits = assets
    .filter((a) => a.condition === 'Baik')
    .reduce((acc, a) => acc + Number(a.qty), 0);
  const issueUnits = assets
    .filter((a) => a.condition !== 'Baik')
    .reduce((acc, a) => acc + Number(a.qty), 0);
  return { totalValue, totalUnits, itemTypes: assets.length, goodUnits, issueUnits };
}

export function getPOProductionProgress(po: PreOrder, productions: ProductionBatch[]) {
  const producedByProduct: Record<string, number> = {};
  productions
    .filter((b) => b.poId === po.id)
    .forEach((b) => {
      producedByProduct[b.productId] = (producedByProduct[b.productId] || 0) + Number(b.qty);
    });
  const allDone =
    po.items.length > 0 &&
    po.items.every((it) => (producedByProduct[it.id] || 0) >= Number(it.qty));
  return { producedByProduct, allDone };
}

export function buildCashflowCSV(cashflow: CashflowEntry[]): string {
  const headers = ['ID', 'Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Nominal'];
  const rows = cashflow.map((c) => [
    c.id,
    c.date,
    c.type,
    `"${c.category.replace(/"/g, '""')}"`,
    `"${c.note.replace(/"/g, '""')}"`,
    c.amount,
  ]);
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function buildAssetsCSV(assets: Asset[]): string {
  const headers = [
    'ID',
    'Nama Aset',
    'Kategori',
    'Qty',
    'Harga Satuan',
    'Total Nilai',
    'Tgl Beli',
    'Kondisi',
    'Lokasi',
  ];
  const rows = assets.map((a) => [
    a.id,
    `"${a.name.replace(/"/g, '""')}"`,
    `"${a.category.replace(/"/g, '""')}"`,
    a.qty,
    a.price,
    a.qty * a.price,
    a.purchaseDate || '',
    `"${a.condition.replace(/"/g, '""')}"`,
    `"${(a.location || '').replace(/"/g, '""')}"`,
  ]);
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
