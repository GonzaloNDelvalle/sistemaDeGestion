/** Cálculo puro de costos de una compra (sin base de datos, para poder probarlo). */

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Reparte los gastos adicionales (envío, otros) entre las líneas según su valor: cada unidad paga lo mismo en proporción a su costo. */
export function landedCosts(lines: { quantity: number; unitCost: number }[], extra: number): number[] {
  const value = lines.reduce((a, l) => a + l.quantity * l.unitCost, 0);
  if (extra <= 0 || value <= 0) return lines.map((l) => r2(l.unitCost));
  return lines.map((l) => r2(l.unitCost + (extra * l.unitCost) / value));
}

/** Costo promedio ponderado al recibir `qty` unidades a `landed`. Sin costo previo o sin stock, el costo es el de la compra. */
export function avgAfterPurchase(stock: number, avg: number | null, qty: number, landed: number): number {
  if (avg == null || stock <= 0) return r2(landed);
  return r2((stock * avg + qty * landed) / (stock + qty));
}

/** Deshace una compra del costo promedio. Si no queda stock (o no había costo), vuelve al costo de antes de la compra. */
export function avgAfterCancel(stock: number, avg: number | null, qty: number, landed: number, prevAvg: number | null): number | null {
  const remaining = stock - qty;
  if (avg == null || remaining <= 0) return prevAvg;
  return Math.max(0, r2((stock * avg - qty * landed) / remaining));
}
