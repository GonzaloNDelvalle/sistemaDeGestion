import { describe, expect, it } from "vitest";
import { cashDiscountFromSurcharge, fmtPercent, listPrice, surchargeForCashDiscount } from "./money";

describe("descuento en efectivo → recargo de lista", () => {
  it("15 % de descuento equivale a 17,64706 % de recargo", () => {
    expect(surchargeForCashDiscount(15)).toBe(17.64706);
  });

  it("la lista es efectivo ÷ 0,85 y el efectivo queda 15 % abajo", () => {
    const sur = surchargeForCashDiscount(15);
    expect(listPrice(40990, sur)).toBe(48224); // 40.990 ÷ 0,85 = 48.223,5
    expect(listPrice(20000, sur)).toBe(23529);
    for (const cash of [9990, 15500, 40990, 89990, 249990]) {
      const list = listPrice(cash, sur);
      expect(list).toBe(Math.round(cash / 0.85));
      expect(Math.round((1 - cash / list) * 100)).toBe(15);
    }
  });

  it("vuelve al descuento desde el recargo", () => {
    expect(cashDiscountFromSurcharge(surchargeForCashDiscount(15))).toBe(15);
    expect(cashDiscountFromSurcharge(19.5)).toBe(16.32); // el recargo viejo daba 16 % en la web
    expect(cashDiscountFromSurcharge(0)).toBe(0);
  });

  it("rechaza descuentos imposibles", () => {
    expect(surchargeForCashDiscount(100)).toBeNaN();
    expect(surchargeForCashDiscount(-1)).toBeNaN();
  });

  it("formatea el porcentaje", () => {
    expect(fmtPercent(15)).toBe("15 %");
    expect(fmtPercent(16.32)).toBe("16,32 %");
  });
});
