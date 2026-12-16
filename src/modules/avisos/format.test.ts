import { describe, expect, it } from "vitest";
import { buildDiffEmail, buildSummaryEmail, dayKeyAR, hourAR, summaryDue } from "./format";

describe("hora argentina", () => {
  it("usa UTC−3", () => {
    const d = new Date("2026-12-16T01:30:00Z"); // 22:30 del 15/12 en Argentina
    expect(dayKeyAR(d)).toBe("2026-12-15");
    expect(hourAR(d)).toBe(22);
  });
});

describe("resumen diario: cuándo sale", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 15, h + 3, 0, 0));
  it("no antes de la hora elegida", () => expect(summaryDue(at(19), 20, false)).toBe(false));
  it("sí desde la hora elegida", () => { expect(summaryDue(at(20), 20, false)).toBe(true); expect(summaryDue(at(23), 20, false)).toBe(true); });
  it("una sola vez por día", () => expect(summaryDue(at(21), 20, true)).toBe(false));
});

describe("emails", () => {
  const base = { brand: "OL. Indumenti", url: "https://sistema.test", day: "2026-12-15", salesCount: 0, salesTotal: 0, byChannel: [], refunded: 0, returnsToCheck: 0, outOfStock: 0, lowStock: 0, lowList: [], webToReview: 0 };
  it("día sin ventas", () => {
    const m = buildSummaryEmail(base);
    expect(m.subject).toBe("OL. Indumenti: resumen del 15/12/2026");
    expect(m.text).toContain("Hoy no hubo ventas.");
  });
  it("con ventas, stock y escapado de HTML", () => {
    const m = buildSummaryEmail({ ...base, brand: "A<b>", salesCount: 2, salesTotal: 50000, byChannel: [{ name: "Local", count: 2, total: 50000 }], outOfStock: 1, lowStock: 2, lowList: [{ name: "Remera <x>", size: "M", stock: 1 }] });
    expect(m.text).toContain("Ventas: 2");
    expect(m.html).toContain("A&lt;b&gt;");
    expect(m.html).toContain("Remera &lt;x&gt;");
    expect(m.html).not.toContain("<x>");
  });
  it("usa el mismo marco que la tienda: logo, volanta y botón", () => {
    const h = buildSummaryEmail(base).html;
    expect(h).toContain("https://sistema.test/logo.png");
    expect(h).toContain("Resumen diario");
    expect(h).toContain("Abrir el sistema");
    expect(buildSummaryEmail({ ...base, color: "javascript:x" }).html).toContain("#3d2105");
  });
  it("diferencias", () => {
    const m = buildDiffEmail({ brand: "OL", status: "DIFFERENCES", diffCount: 3, stockDiffs: 2, missingInWeb: 0, unknownInSystem: 1, ordersWithoutSale: 0, failedEvents: 0, url: "https://x/ajustes" });
    expect(m.subject).toBe("OL: 3 diferencias con la web");
    expect(m.text).toContain("2 prendas con stock distinto");
    expect(buildDiffEmail({ brand: "OL", status: "ERROR", diffCount: 1, error: "caído", stockDiffs: 0, missingInWeb: 0, unknownInSystem: 0, ordersWithoutSale: 0, failedEvents: 0, url: "u" }).subject).toContain("falló");
  });
});
