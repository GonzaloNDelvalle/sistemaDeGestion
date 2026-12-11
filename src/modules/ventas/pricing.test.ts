import { describe, expect, it } from "vitest";
import { calcSale, effectiveCash, type PricedMethod } from "./pricing";

const M = (id: string, list: boolean, feePercent = 0): [string, PricedMethod] => [id, { id, list, feePercent }];
const methods = new Map<string, PricedMethod>([M("cash", false), M("card", true, 3), M("debit", false, 1.5)]);
const base = { methods, surchargePercent: 19.5 };

describe("effectiveCash", () => {
  it("usa el precio propio de la variante si existe", () => expect(effectiveCash(10000, 12000, 0)).toBe(12000));
  it("aplica el descuento del producto y redondea", () => expect(effectiveCash(10000, null, 15)).toBe(8500));
  it("redondea al peso", () => expect(effectiveCash(999, null, 10)).toBe(899));
});

describe("calcSale", () => {
  it("efectivo: cobra el precio efectivo, sin recargo", () => {
    const c = calcSale({ ...base, lines: [{ cash: 10000, qty: 2, noSurcharge: false }], discountPercent: 0, payments: [{ methodId: "cash", part: null }] });
    expect(c.base).toBe(20000);
    expect(c.total).toBe(20000);
  });

  it("crédito: suma el recargo de lista (19,5 %)", () => {
    const c = calcSale({ ...base, lines: [{ cash: 10000, qty: 1, noSurcharge: false }], discountPercent: 0, payments: [{ methodId: "card", part: null }] });
    expect(c.total).toBe(11950);
    expect(c.fees).toBeCloseTo(358.5, 5); // 3 % de lo cobrado
  });

  it("débito (precio efectivo) no lleva recargo y registra la comisión", () => {
    const c = calcSale({ ...base, lines: [{ cash: 10000, qty: 1, noSurcharge: false }], discountPercent: 0, payments: [{ methodId: "debit", part: null }] });
    expect(c.total).toBe(10000);
    expect(c.fees).toBeCloseTo(150, 5);
  });

  it("Sale (sin recargo) no lleva recargo ni con tarjeta", () => {
    const c = calcSale({ ...base, lines: [{ cash: 5000, qty: 1, noSurcharge: true }], discountPercent: 0, payments: [{ methodId: "card", part: null }] });
    expect(c.total).toBe(5000);
    expect(c.ratio).toBe(0);
  });

  it("mezcla: el recargo solo cae sobre la parte pagada con tarjeta", () => {
    const c = calcSale({ ...base, lines: [{ cash: 10000, qty: 1, noSurcharge: false }], discountPercent: 0, payments: [{ methodId: "cash", part: 4000 }, { methodId: "card", part: null }] });
    expect(c.payments[0].charged).toBe(4000);
    expect(c.payments[1].part).toBe(6000);
    expect(c.payments[1].charged).toBe(7170);
    expect(c.total).toBe(11170);
  });

  it("mezcla con un producto Sale: el recargo solo alcanza a la proporción que lo admite", () => {
    const c = calcSale({ ...base, lines: [{ cash: 8000, qty: 1, noSurcharge: false }, { cash: 2000, qty: 1, noSurcharge: true }], discountPercent: 0, payments: [{ methodId: "card", part: null }] });
    expect(c.ratio).toBeCloseTo(0.8, 10);
    expect(c.total).toBe(11560); // 10000 × (1 + 19,5 % × 0,8)
  });

  it("descuento: se aplica al precio efectivo antes del recargo", () => {
    const c = calcSale({ ...base, lines: [{ cash: 10000, qty: 1, noSurcharge: false }], discountPercent: 10, payments: [{ methodId: "card", part: null }] });
    expect(c.discount).toBe(1000);
    expect(c.target).toBe(9000);
    expect(c.total).toBe(10755);
  });

  it("los totales por línea suman exactamente el total cobrado", () => {
    const c = calcSale({ ...base, lines: [{ cash: 3333, qty: 1, noSurcharge: false }, { cash: 4999, qty: 3, noSurcharge: false }, { cash: 1, qty: 1, noSurcharge: true }], discountPercent: 7, payments: [{ methodId: "card", part: null }] });
    expect(c.lineTotals.reduce((a, x) => a + x, 0)).toBe(c.total);
  });

  it("si lo cargado en los medios no cubre el total, sumParts lo delata", () => {
    const c = calcSale({ ...base, lines: [{ cash: 10000, qty: 1, noSurcharge: false }], discountPercent: 0, payments: [{ methodId: "cash", part: 4000 }, { methodId: "card", part: 3000 }] });
    expect(c.sumParts).toBe(7000);
    expect(c.target).toBe(10000);
  });
});
