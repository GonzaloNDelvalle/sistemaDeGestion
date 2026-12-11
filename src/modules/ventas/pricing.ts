// Cálculo de una venta. Puro (sin base ni servidor): lo usan la pantalla y el servidor, así los números coinciden.
// Regla: la venta se arma a precio efectivo/transferencia; la parte pagada con un medio de LISTA lleva el recargo,
// salvo en los productos "sin recargo" (Sale). Con un solo medio da el precio ef/transf o el de lista exacto.

export type PricedLine = { cash: number; qty: number; noSurcharge: boolean };
export type PricedPayment = { methodId: string; part: number | null }; // part null = "el resto" (solo el último)
export type PricedMethod = { id: string; list: boolean; feePercent: number };

export type SaleCalc = {
  base: number; // suma a precio efectivo
  discount: number;
  target: number; // base − descuento, a precio efectivo
  ratio: number; // proporción de la venta que admite recargo
  payments: { methodId: string; part: number; charged: number; fee: number }[];
  sumParts: number;
  total: number; // lo que se cobra
  fees: number;
  lineTotals: number[]; // parte del total cobrado que le toca a cada línea (suman exacto el total)
};

const r = (n: number) => Math.round(n);

export function calcSale(args: {
  lines: PricedLine[];
  discountPercent: number;
  payments: PricedPayment[];
  methods: Map<string, PricedMethod>;
  surchargePercent: number;
}): SaleCalc {
  const { lines, discountPercent, payments, methods, surchargePercent } = args;
  const base = lines.reduce((a, l) => a + l.cash * l.qty, 0);
  const surBase = lines.reduce((a, l) => a + (l.noSurcharge ? 0 : l.cash * l.qty), 0);
  const ratio = base > 0 ? surBase / base : 0;
  const discount = base * discountPercent / 100;
  const target = r(base - discount);
  const explicit = payments.reduce((a, p) => a + (p.part ?? 0), 0);

  const rows = payments.map((p, i) => {
    const m = methods.get(p.methodId);
    const last = i === payments.length - 1;
    const part = p.part ?? (last ? Math.max(0, target - explicit) : 0);
    const charged = r(m?.list ? part * (1 + surchargePercent / 100 * ratio) : part);
    const fee = (charged * (m?.feePercent ?? 0)) / 100;
    return { methodId: p.methodId, part, charged, fee };
  });
  const sumParts = rows.reduce((a, x) => a + x.part, 0);
  const total = rows.reduce((a, x) => a + x.charged, 0);
  const fees = rows.reduce((a, x) => a + x.fee, 0);

  // Reparto del total entre las líneas, proporcional a su precio efectivo; la última absorbe el redondeo.
  let left = total;
  const lineTotals = lines.map((l, i) => {
    const v = i === lines.length - 1 ? left : r(base > 0 ? total * (l.cash * l.qty) / base : 0);
    left -= v;
    return v;
  });
  return { base, discount, target, ratio, payments: rows, sumParts, total, fees, lineTotals };
}

/** Precio efectivo unitario: precio propio de la variante o del producto, menos el descuento del producto. */
export function effectiveCash(productCash: number, variantOverride: number | null, discountPercent: number): number {
  return r((variantOverride ?? productCash) * (1 - discountPercent / 100));
}
