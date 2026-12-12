/** Cálculos de la calculadora de precios (puros). Los porcentajes van de 0 a 100. */

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Precio = costo / (1 − cargos − margen). Devuelve null si los cargos y el margen suman 100 % o más (no hay precio posible). */
export function priceFor(cost: number, feePct: number, marginPct: number): number | null {
  const d = 1 - feePct / 100 - marginPct / 100;
  if (cost <= 0 || d <= 0) return null;
  return r2(cost / d);
}

/** Modo inverso: margen real (%) que deja un precio, después de cargos y costo. */
export function marginFor(cost: number, price: number, feePct: number): number | null {
  if (price <= 0 || cost <= 0) return null;
  return r2((1 - feePct / 100 - cost / price) * 100);
}

/** Precio mínimo sin pérdida: margen 0. */
export const breakEven = (cost: number, feePct: number) => priceFor(cost, feePct, 0);

/** Pasa un precio al múltiplo de `step` más cercano (1 = al peso). */
export const roundTo = (n: number, step: number) => Math.round(n / Math.max(1, step)) * Math.max(1, step);
