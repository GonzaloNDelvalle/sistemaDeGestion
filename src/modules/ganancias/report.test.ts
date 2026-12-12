import { describe, expect, it } from "vitest";
import { buildReport, type SaleIn } from "./report";

const sale = (over: Partial<SaleIn> = {}): SaleIn => ({
  channel: "Local", total: 10000, fees: 0,
  lines: [{ product: "Remera", category: "Remeras", qty: 1, lineTotal: 10000, unitCost: 6000 }],
  payments: [{ method: "Efectivo", amount: 10000, fee: 0 }], ...over,
});

describe("buildReport", () => {
  it("venta con costo: ganancia = venta − costo", () => {
    const r = buildReport([sale()], [], []);
    expect(r.sold).toBe(10000);
    expect(r.profit).toBe(4000);
    expect(r.coveragePct).toBe(100);
  });
  it("las comisiones se restan de la ganancia", () => {
    const r = buildReport([sale({ fees: 1000 })], [], []);
    expect(r.profit).toBe(3000);
  });
  it("una venta sin costo suma al total vendido pero no a la ganancia, y baja la cobertura", () => {
    const r = buildReport([sale(), sale({ lines: [{ product: "Jean", category: "Jeans", qty: 1, lineTotal: 10000, unitCost: null }] })], [], []);
    expect(r.sold).toBe(20000);
    expect(r.profit).toBe(4000);
    expect(r.coveragePct).toBe(50);
  });
  it("una devolución resta lo vendido y la ganancia de esa prenda", () => {
    const r = buildReport([sale()], [{ amount: 10000, lines: [{ product: "Remera", category: "Remeras", qty: 1, amount: 10000, unitCost: 6000 }] }], []);
    expect(r.sold).toBe(0);
    expect(r.profit).toBe(0);
  });
  it("el resultado resta los gastos", () => {
    const r = buildReport([sale()], [], [{ amount: 1500, isFixed: true }, { amount: 500, isFixed: false }]);
    expect(r.expenses).toBe(2000);
    expect(r.fixedExpenses).toBe(1500);
    expect(r.result).toBe(2000);
  });
  it("sin ventas no divide por cero", () => {
    const r = buildReport([], [], []);
    expect(r.coveragePct).toBeNull();
    expect(r.byProduct).toEqual([]);
  });
  it("agrupa por canal, medio de pago y producto", () => {
    const r = buildReport([sale(), sale({ channel: "Instagram", payments: [{ method: "Transferencia", amount: 10000, fee: 0 }] })], [], []);
    expect(r.byChannel.map((c) => c.name).sort()).toEqual(["Instagram", "Local"]);
    expect(r.byMethod).toHaveLength(2);
    expect(r.byProduct[0].sold).toBe(20000);
    expect(r.byProduct[0].margin).toBe(40);
  });
});
