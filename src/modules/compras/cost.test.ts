import { describe, expect, it } from "vitest";
import { avgAfterCancel, avgAfterPurchase, landedCosts } from "./cost";

describe("landedCosts", () => {
  it("sin gastos adicionales deja el costo igual", () => {
    expect(landedCosts([{ quantity: 2, unitCost: 1000 }], 0)).toEqual([1000]);
  });
  it("reparte el envío según el valor de cada línea", () => {
    // valor total 2*1000 + 1*3000 = 5000; envío 500 = 10 % del valor
    expect(landedCosts([{ quantity: 2, unitCost: 1000 }, { quantity: 1, unitCost: 3000 }], 500)).toEqual([1100, 3300]);
  });
  it("la suma de lo repartido cubre el gasto", () => {
    const lines = [{ quantity: 3, unitCost: 700 }, { quantity: 5, unitCost: 1300 }];
    const l = landedCosts(lines, 1000);
    const total = lines.reduce((a, x, i) => a + x.quantity * l[i], 0);
    expect(Math.abs(total - (3 * 700 + 5 * 1300 + 1000))).toBeLessThan(5);
  });
});

describe("costo promedio", () => {
  it("sin costo previo toma el de la compra", () => expect(avgAfterPurchase(0, null, 5, 1200)).toBe(1200));
  it("con stock negativo o cero toma el de la compra", () => {
    expect(avgAfterPurchase(0, 900, 5, 1200)).toBe(1200);
    expect(avgAfterPurchase(-2, 900, 5, 1200)).toBe(1200);
  });
  it("pondera por unidades", () => expect(avgAfterPurchase(10, 1000, 10, 1200)).toBe(1100));
  it("sin stock previo con costo cargado y stock positivo pondera", () => expect(avgAfterPurchase(3, 1000, 1, 2000)).toBe(1250));
  it("anular devuelve el promedio anterior", () => {
    expect(avgAfterCancel(20, 1100, 10, 1200, 1000)).toBe(1000);
  });
  it("anular sin stock restante vuelve al costo previo", () => {
    expect(avgAfterCancel(10, 1200, 10, 1200, 900)).toBe(900);
    expect(avgAfterCancel(10, 1200, 10, 1200, null)).toBeNull();
  });
});
