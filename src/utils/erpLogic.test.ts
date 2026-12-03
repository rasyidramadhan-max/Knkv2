import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppState } from '../types/erp';
import {
  aggregateMultiplePOItems,
  applyPOPayment,
  applyPOStatusChange,
  applyPurchaseNota,
  buildAssetsCSV,
  buildCashflowCSV,
  calculateBOMCost,
  calculateCartTotals,
  calculatePOTotals,
  checkoutCart,
  computeAssetMetrics,
  computeDashboardMetrics,
  computeProfitLossMetrics,
  executeProductionBatch,
  isDividendCategory,
  parsePOIds,
  rollbackProductionBatch,
} from './erpLogic';

function createFixtureState(): AppState {
  return {
    brand: {
      name: 'BakeFlow Artisan Bakery',
      subtitle: 'ERP Bakery, PO & POS',
      address: 'Jl. Roti Hangat No. 12',
      logo: '',
    },
    products: [
      {
        id: 'PRD-01',
        image: '',
        name: 'Butter Croissant',
        category: 'Pastry',
        cost: 11200,
        price: 24000,
        stock: 10,
        bom: [
          { ingredientId: 'BHN-01', qty: 0.1 },
          { ingredientId: 'BHN-02', qty: 0.05 },
        ],
      },
    ],
    ingredients: [
      { id: 'BHN-01', name: 'Tepung', unit: 'kg', stock: 5, minStock: 2, costPerUnit: 15000 },
      { id: 'BHN-02', name: 'Butter', unit: 'kg', stock: 2, minStock: 1, costPerUnit: 160000 },
    ],
    purchases: [],
    productions: [],
    preorders: [
      {
        id: 'PO-101',
        orderDate: '2026-12-01T08:00:00.000Z',
        dueDate: '2026-12-03',
        customer: 'Ibu Melati',
        phone: '0812345',
        status: 'Menunggu',
        subtotal: 240000,
        discount: 0,
        total: 240000,
        paidAmount: 100000,
        note: '',
        items: [{ id: 'PRD-01', name: 'Butter Croissant', price: 24000, qty: 10 }],
        payments: [{ date: '2026-12-01T08:00:00.000Z', amount: 100000, method: 'Transfer', type: 'DP Awal' }],
      },
    ],
    sales: [],
    cashflow: [
      {
        id: 'CF-1',
        date: '2026-12-01T08:00:00.000Z',
        type: 'masuk',
        category: 'DP Pre-Order',
        note: 'DP #PO-101',
        amount: 100000,
      },
    ],
    assets: [
      {
        id: 'AST-01',
        name: 'Oven Deck',
        category: 'Peralatan Dapur',
        qty: 2,
        price: 5000000,
        purchaseDate: '2026-01-01',
        condition: 'Baik',
        location: 'Dapur',
      },
      {
        id: 'AST-02',
        name: 'Mixer',
        category: 'Peralatan Dapur',
        qty: 1,
        price: 3000000,
        purchaseDate: '2026-01-01',
        condition: 'Perlu Perawatan',
        location: 'Dapur',
      },
    ],
  };
}

test('calculateBOMCost computes unit ingredient cost accurately', () => {
  const state = createFixtureState();
  const cost = calculateBOMCost(state.products[0].bom, state.ingredients);
  // 0.1 * 15000 + 0.05 * 160000 = 1500 + 8000 = 9500
  assert.equal(cost, 9500);
});

test('calculateCartTotals and calculatePOTotals enforce floors and caps', () => {
  const cartTotals = calculateCartTotals(
    [{ id: 'PRD-01', name: 'Croissant', price: 24000, qty: 2 }],
    8000,
    50000
  );
  assert.deepEqual(cartTotals, { subtotal: 48000, discount: 8000, total: 40000, change: 10000 });

  const poTotals = calculatePOTotals(
    [{ id: 'PRD-01', name: 'Croissant', price: 24000, qty: 2 }],
    0,
    999999
  );
  assert.deepEqual(poTotals, { subtotal: 48000, discount: 0, total: 48000, dp: 48000, remaining: 0 });
});

test('executeProductionBatch deducts ingredients, adds product stock, updates PO status, and rolls back cleanly', () => {
  const state = createFixtureState();
  const result = executeProductionBatch(state, {
    productId: 'PRD-01',
    qty: 10,
    poId: 'PO-101',
    autoUpdatePOStatus: true,
    batchId: 'BCH-TEST',
    nowIso: '2026-12-02T10:00:00.000Z',
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.equal(result.nextState.products[0].stock, 20);
  assert.equal(result.nextState.ingredients[0].stock, 4); // 5 - (0.1 * 10)
  assert.equal(result.nextState.ingredients[1].stock, 1.5); // 2 - (0.05 * 10)
  assert.equal(result.nextState.preorders[0].status, 'Diproses');
  assert.equal(result.batch.totalCost, 95000);

  // Rejects when insufficient stock
  const overResult = executeProductionBatch(result.nextState, {
    productId: 'PRD-01',
    qty: 100,
  });
  assert.equal(overResult.ok, false);

  // Rollback restores exact prior stocks
  const rolledBack = rollbackProductionBatch(result.nextState, 'BCH-TEST');
  assert.equal(rolledBack.products[0].stock, 10);
  assert.equal(rolledBack.ingredients[0].stock, 5);
  assert.equal(rolledBack.ingredients[1].stock, 2);
  assert.equal(rolledBack.productions.length, 0);
});

test('checkoutCart deducts product stock and records sale + cashflow', () => {
  const state = createFixtureState();
  const res = checkoutCart(state, {
    items: [{ id: 'PRD-01', name: 'Butter Croissant', price: 24000, qty: 3 }],
    customer: 'Budi',
    payment: 'QRIS',
    discount: 2000,
    invId: 'INV-999',
  });

  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.nextState.products[0].stock, 7);
  assert.equal(res.sale.total, 70000);
  assert.equal(res.nextState.sales.length, 1);
  assert.equal(res.nextState.cashflow[0].amount, 70000);
  assert.equal(res.nextState.cashflow[0].type, 'masuk');
});

test('applyPOPayment marks PO settled and logs cashflow', () => {
  const state = createFixtureState();
  const res = applyPOPayment(state, {
    poId: 'PO-101',
    amount: 140000,
    method: 'Tunai',
  });

  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.isLunas, true);
  assert.equal(res.nextState.preorders[0].paidAmount, 240000);
  assert.equal(res.nextState.preorders[0].payments.length, 2);
  assert.equal(res.nextState.cashflow[0].amount, 140000);
});

test('applyPurchaseNota updates ingredient stock, unit cost, and cashflow', () => {
  const state = createFixtureState();
  const res = applyPurchaseNota(state, {
    notaNo: 'NOTA-55',
    date: '2026-12-02',
    supplier: 'TBK Sinar',
    extraFee: 10000,
    items: [
      {
        ingredientId: 'BHN-01',
        name: 'Tepung',
        unit: 'kg',
        qty: 10,
        actualTotal: 160000,
        unitCost: 16000,
      },
    ],
    updatePrice: true,
    recordCashflow: true,
  });

  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.nota.total, 170000);
  assert.equal(res.nextState.ingredients[0].stock, 15);
  assert.equal(res.nextState.ingredients[0].costPerUnit, 16000);
  assert.equal(res.nextState.cashflow[0].type, 'keluar');
  assert.equal(res.nextState.cashflow[0].amount, 170000);
});

test('computeDashboardMetrics, computeAssetMetrics, and CSV builders return expected values', () => {
  const state = createFixtureState();
  const dash = computeDashboardMetrics(state);
  assert.equal(dash.cashIn, 100000);
  assert.equal(dash.cashOut, 0);
  assert.equal(dash.netCash, 100000);
  assert.equal(dash.unpaidPOCount, 1);
  assert.equal(dash.totalReceivable, 140000);
  assert.equal(dash.totalAssetValue, 13000000);

  const assetMetrics = computeAssetMetrics(state.assets);
  assert.equal(assetMetrics.totalUnits, 3);
  assert.equal(assetMetrics.goodUnits, 2);
  assert.equal(assetMetrics.issueUnits, 1);

  assert.ok(buildCashflowCSV(state.cashflow).includes('DP Pre-Order'));
  assert.ok(buildAssetsCSV(state.assets).includes('Oven Deck'));
});

test('aggregateMultiplePOItems sums bread needs across multiple POs and tracks multi-PO batch completion', () => {
  const base = createFixtureState();
  const state: AppState = {
    ...base,
    products: [
      ...base.products,
      {
        id: 'PRD-02',
        image: '',
        name: 'Sourdough Loaf',
        category: 'Roti',
        cost: 15000,
        price: 38000,
        stock: 4,
        bom: [{ ingredientId: 'BHN-01', qty: 0.2 }],
      },
    ],
    ingredients: [
      { id: 'BHN-01', name: 'Tepung', unit: 'kg', stock: 20, minStock: 2, costPerUnit: 15000 },
      { id: 'BHN-02', name: 'Butter', unit: 'kg', stock: 5, minStock: 1, costPerUnit: 160000 },
    ],
    preorders: [
      ...base.preorders,
      {
        id: 'PO-102',
        orderDate: '2026-12-01T09:00:00.000Z',
        dueDate: '2026-12-03',
        customer: 'Pak Budi',
        phone: '0819999',
        status: 'Menunggu',
        subtotal: 272000,
        discount: 0,
        total: 272000,
        paidAmount: 272000,
        note: '',
        items: [
          { id: 'PRD-01', name: 'Butter Croissant', price: 24000, qty: 5 },
          { id: 'PRD-02', name: 'Sourdough Loaf', price: 38000, qty: 4 },
        ],
        payments: [],
      },
    ],
  };

  const initialSummary = aggregateMultiplePOItems(
    state.preorders,
    state.productions,
    state.products,
    state.preorders
  );
  assert.equal(initialSummary.totalOrderedPcs, 19); // 10+5 croissant + 4 sourdough
  assert.equal(initialSummary.totalRemainPcs, 19);
  assert.equal(initialSummary.items.length, 2);
  assert.equal(initialSummary.items[0].productId, 'PRD-01');
  assert.equal(initialSummary.items[0].totalOrdered, 15);
  assert.equal(initialSummary.items[0].remainQty, 15);
  assert.equal(initialSummary.items[0].poBreakdown.length, 2);

  // Produce 15 Butter Croissant linked to BOTH POs
  const batchRes = executeProductionBatch(state, {
    productId: 'PRD-01',
    qty: 15,
    poIds: ['PO-101', 'PO-102'],
    autoUpdatePOStatus: true,
    batchId: 'BCH-MULTI',
  });
  assert.equal(batchRes.ok, true);
  if (!batchRes.ok) return;

  assert.deepEqual(parsePOIds(batchRes.batch.poId), ['PO-101', 'PO-102']);
  assert.equal(batchRes.nextState.preorders[0].status, 'Diproses');
  assert.equal(batchRes.nextState.preorders[1].status, 'Diproses');

  const afterSummary = aggregateMultiplePOItems(
    batchRes.nextState.preorders,
    batchRes.nextState.productions,
    batchRes.nextState.products,
    batchRes.nextState.preorders
  );
  const croissantNeed = afterSummary.items.find((i) => i.productId === 'PRD-01');
  const sourdoughNeed = afterSummary.items.find((i) => i.productId === 'PRD-02');
  assert.equal(croissantNeed?.remainQty, 0);
  assert.equal(sourdoughNeed?.remainQty, 4);
  assert.equal(afterSummary.totalRemainPcs, 4);
  assert.deepEqual(afterSummary.readyPOIds, ['PO-101']);
});

test('applyPOStatusChange deducts product stock on Selesai, prevents double deduction, and restores on revert', () => {
  const base = createFixtureState(); // PRD-01 stock = 10, PO-101 orders 10
  const finished = applyPOStatusChange(base, 'PO-101', 'Selesai');
  assert.equal(finished.stockAction, 'deducted');
  assert.equal(finished.nextState.products[0].stock, 0);
  assert.equal(finished.nextState.preorders[0].stockDeducted, true);

  // Calling Selesai again does NOT deduct twice
  const repeat = applyPOStatusChange(finished.nextState, 'PO-101', 'Selesai');
  assert.equal(repeat.stockAction, 'none');
  assert.equal(repeat.nextState.products[0].stock, 0);

  // Reverting status out of Selesai restores exact deducted stock
  const reverted = applyPOStatusChange(finished.nextState, 'PO-101', 'Diproses');
  assert.equal(reverted.stockAction, 'restored');
  assert.equal(reverted.nextState.products[0].stock, 10);
  assert.equal(reverted.nextState.preorders[0].stockDeducted, false);

  // Completing with less stock than ordered clamps cleanly and restores exact deducted amount
  const lowStockState: AppState = {
    ...base,
    products: [{ ...base.products[0], stock: 4 }],
  };
  const partialFinish = applyPOStatusChange(lowStockState, 'PO-101', 'Selesai');
  assert.equal(partialFinish.stockAction, 'deducted');
  assert.equal(partialFinish.nextState.products[0].stock, 0);
  assert.equal(partialFinish.shortItems.length, 1);

  const partialRevert = applyPOStatusChange(partialFinish.nextState, 'PO-101', 'Dibatalkan');
  assert.equal(partialRevert.nextState.products[0].stock, 4);
});

test('computeProfitLossMetrics isolates Dividen cashflow so it updates cash without reducing Profit & Loss', () => {
  assert.equal(isDividendCategory('Dividen'), true);
  assert.equal(isDividendCategory('dividen pemegang saham'), true);
  assert.equal(isDividendCategory('Penjualan POS'), false);

  const base = createFixtureState();
  const withExpenseAndDividend: AppState = {
    ...base,
    cashflow: [
      ...base.cashflow, // +100.000 DP Pre-Order
      {
        id: 'CF-EXP',
        date: '2026-12-02T09:00:00.000Z',
        type: 'keluar',
        category: 'Listrik & Air',
        note: 'Tagihan listrik',
        amount: 25000,
      },
      {
        id: 'CF-DIV-IN',
        date: '2026-12-02T10:00:00.000Z',
        type: 'masuk',
        category: 'Dividen',
        note: 'Dividen masuk kas',
        amount: 50000,
      },
      {
        id: 'CF-DIV-OUT',
        date: '2026-12-02T11:00:00.000Z',
        type: 'keluar',
        category: 'Dividen',
        note: 'Pembagian dividen owner',
        amount: 40000,
      },
    ],
  };

  const dash = computeDashboardMetrics(withExpenseAndDividend);
  // Real cashflow reflects all cash movements: +100k + 50k = 150k in; 25k + 40k = 65k out -> 85k netCash
  assert.equal(dash.cashIn, 150000);
  assert.equal(dash.cashOut, 65000);
  assert.equal(dash.netCash, 85000);

  // Profit & Loss stays strictly operational: 100k - 25k = 75k (unaffected by Dividen)
  const pl = computeProfitLossMetrics(withExpenseAndDividend.cashflow);
  assert.equal(pl.operatingIncome, 100000);
  assert.equal(pl.operatingExpense, 25000);
  assert.equal(pl.netProfit, 75000);
  assert.equal(pl.dividendIn, 50000);
  assert.equal(pl.dividendOut, 40000);
  assert.equal(pl.totalDividend, 90000);
  assert.deepEqual(dash.profitLoss, pl);
});

