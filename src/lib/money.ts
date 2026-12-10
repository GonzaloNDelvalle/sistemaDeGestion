export const ars = (n: number) => "$ " + Math.round(n).toLocaleString("es-AR");

/** Precio de lista = efectivo/transferencia + recargo, redondeado a múltiplo de `rounding` pesos (1 = al peso). */
export function listPrice(cash: number, surchargePercent: number, rounding = 1): number {
  const step = Math.max(1, rounding);
  return Math.round((cash * (1 + surchargePercent / 100)) / step) * step;
}
