export const ars = (n: number) => "$ " + Math.round(n).toLocaleString("es-AR");

/** Precio de lista = efectivo/transferencia + recargo, redondeado a múltiplo de `rounding` pesos (1 = al peso). */
export function listPrice(cash: number, surchargePercent: number, rounding = 1): number {
  const step = Math.max(1, rounding);
  return Math.round((cash * (1 + surchargePercent / 100)) / step) * step;
}

/**
 * Recargo de lista que hace que, al descontar `discountPercent` sobre la lista, quede justo el precio efectivo:
 * lista = efectivo ÷ (1 − descuento). 15 % de descuento → recargo de 17,64706 %. Se guarda con 5 decimales.
 */
export function surchargeForCashDiscount(discountPercent: number): number {
  if (!(discountPercent >= 0 && discountPercent < 100)) return NaN;
  return Math.round((100 / (100 - discountPercent) - 1) * 100 * 1e5) / 1e5;
}

/** Descuento que ve quien paga en efectivo/transferencia frente a la lista (inverso del anterior, a 2 decimales). */
export function cashDiscountFromSurcharge(surchargePercent: number): number {
  return Math.round((1 - 1 / (1 + surchargePercent / 100)) * 100 * 100) / 100;
}

/** "15 %", "16,32 %": porcentaje en formato argentino con hasta 2 decimales. */
export const fmtPercent = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 2 }) + " %";
