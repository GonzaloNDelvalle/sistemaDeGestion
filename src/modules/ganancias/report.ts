/** Reporte de ventas y ganancias (puro). La ganancia solo cuenta lo que tiene costo; el total vendido cuenta todo. */

export type SaleIn = {
  channel: string; total: number; fees: number;
  lines: { product: string; category: string; qty: number; lineTotal: number; unitCost: number | null }[];
  payments: { method: string; amount: number; fee: number }[];
};
export type ReturnIn = { amount: number; lines: { product: string; category: string; qty: number; amount: number; unitCost: number | null }[] };
export type ExpenseIn = { amount: number; isFixed: boolean };

type Acc = { sold: number; profit: number; covered: number };
const r2 = (n: number) => Math.round(n * 100) / 100;

function add(m: Map<string, Acc>, key: string, sold: number, profit: number, covered: number) {
  const a = m.get(key) ?? { sold: 0, profit: 0, covered: 0 };
  a.sold += sold; a.profit += profit; a.covered += covered; m.set(key, a);
}
const rows = (m: Map<string, Acc>) => [...m.entries()].map(([name, a]) => ({ name, sold: r2(a.sold), profit: r2(a.profit), covered: r2(a.covered), margin: a.covered > 0 ? r2((a.profit / a.covered) * 100) : null })).sort((x, y) => y.sold - x.sold);

export function buildReport(sales: SaleIn[], returns: ReturnIn[], expenses: ExpenseIn[]) {
  const byChannel = new Map<string, Acc>(), byCategory = new Map<string, Acc>(), byProduct = new Map<string, Acc>(), byMethod = new Map<string, { amount: number; fees: number }>();
  let gross = 0, refunded = 0, profit = 0, covered = 0;

  for (const s of sales) {
    gross += s.total;
    const feeRate = s.total > 0 ? s.fees / s.total : 0;
    let chProfit = 0, chCovered = 0;
    for (const l of s.lines) {
      if (l.unitCost == null) { add(byCategory, l.category, l.lineTotal, 0, 0); add(byProduct, l.product, l.lineTotal, 0, 0); continue; }
      const p = l.lineTotal - l.unitCost * l.qty - l.lineTotal * feeRate;
      profit += p; covered += l.lineTotal; chProfit += p; chCovered += l.lineTotal;
      add(byCategory, l.category, l.lineTotal, p, l.lineTotal); add(byProduct, l.product, l.lineTotal, p, l.lineTotal);
    }
    add(byChannel, s.channel, s.total, chProfit, chCovered);
    for (const pay of s.payments) { const m = byMethod.get(pay.method) ?? { amount: 0, fees: 0 }; m.amount += pay.amount; m.fees += pay.fee; byMethod.set(pay.method, m); }
  }
  for (const r of returns) {
    refunded += r.amount;
    for (const l of r.lines) {
      if (l.unitCost == null) { add(byCategory, l.category, -l.amount, 0, 0); add(byProduct, l.product, -l.amount, 0, 0); continue; }
      const p = l.amount - l.unitCost * l.qty;
      profit -= p; covered -= l.amount;
      add(byCategory, l.category, -l.amount, -p, -l.amount); add(byProduct, l.product, -l.amount, -p, -l.amount);
    }
  }
  const sold = gross - refunded;
  const exp = expenses.reduce((a, e) => a + e.amount, 0), fixed = expenses.filter((e) => e.isFixed).reduce((a, e) => a + e.amount, 0);
  return {
    sold: r2(sold), gross: r2(gross), refunded: r2(refunded), profit: r2(profit), covered: r2(covered),
    coveragePct: sold > 0 ? r2(Math.max(0, Math.min(100, (covered / sold) * 100))) : null,
    expenses: r2(exp), fixedExpenses: r2(fixed), result: r2(profit - exp),
    sales: sales.length,
    byChannel: rows(byChannel), byCategory: rows(byCategory), byProduct: rows(byProduct),
    byMethod: [...byMethod.entries()].map(([name, m]) => ({ name, amount: r2(m.amount), fees: r2(m.fees) })).sort((a, b) => b.amount - a.amount),
  };
}
