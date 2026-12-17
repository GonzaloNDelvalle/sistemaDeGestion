import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));

const { safeUrl } = await import("./web-link");

describe("safeUrl", () => {
  it("quita espacios y la barra final", () => {
    expect(safeUrl(" https://www.olindumenti.com.ar/ ")).toBe("https://www.olindumenti.com.ar");
    expect(safeUrl("https://www.olindumenti.com.ar/admin/")).toBe("https://www.olindumenti.com.ar/admin");
  });

  it("rechaza vacíos, texto suelto y protocolos raros", () => {
    expect(safeUrl("")).toBeNull();
    expect(safeUrl(undefined)).toBeNull();
    expect(safeUrl("no es una url")).toBeNull();
    expect(safeUrl("javascript:alert(1)")).toBeNull();
  });
});
