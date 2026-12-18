import { describe, expect, test } from "vitest";
import { sendableToWeb } from "./web-rules";

describe("sendableToWeb", () => {
  test("un producto con color en todas sus variantes se puede enviar", () => {
    expect(sendableToWeb({ variants: [{ colorId: "a" }, { colorId: "b" }] })).toBe(true);
  });
  test("si alguna variante no tiene color, la web lo rechazaría: no se envía", () => {
    expect(sendableToWeb({ variants: [{ colorId: "a" }, { colorId: null }] })).toBe(false);
  });
  test("sin variantes no hay nada que enviar", () => {
    expect(sendableToWeb({ variants: [] })).toBe(false);
  });
});
