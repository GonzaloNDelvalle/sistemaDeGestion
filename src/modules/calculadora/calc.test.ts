import { describe, expect, it } from "vitest";
import { breakEven, marginFor, priceFor, roundTo } from "./calc";

describe("calculadora", () => {
  it("precio con margen 40 % y sin cargos", () => expect(priceFor(6000, 0, 40)).toBe(10000));
  it("los cargos suben el precio", () => expect(priceFor(6000, 10, 30)).toBe(10000));
  it("sin precio posible cuando cargos + margen llegan a 100", () => {
    expect(priceFor(6000, 50, 50)).toBeNull();
    expect(priceFor(6000, 60, 50)).toBeNull();
  });
  it("sin costo no calcula", () => expect(priceFor(0, 0, 40)).toBeNull());
  it("el modo inverso es consistente con el directo", () => expect(marginFor(6000, 10000, 10)).toBe(30));
  it("margen negativo si se vende bajo el costo", () => expect(marginFor(6000, 5000, 0)).toBe(-20));
  it("precio mínimo sin pérdida deja margen 0", () => {
    const p = breakEven(6000, 10)!;
    expect(Math.abs(marginFor(6000, p, 10)!)).toBeLessThan(0.01);
  });
  it("redondea al múltiplo", () => {
    expect(roundTo(10234, 100)).toBe(10200);
    expect(roundTo(10250, 100)).toBe(10300);
    expect(roundTo(10234, 1)).toBe(10234);
  });
});
