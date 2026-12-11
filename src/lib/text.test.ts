import { describe, expect, it } from "vitest";
import { matchWords } from "./text";

describe("matchWords", () => {
  const item = "Remera Lila OI-REM-LILA-M-NEG M Negro";
  it("encuentra por palabras sueltas en cualquier orden", () => {
    expect(matchWords(item, "remera negro")).toBe(true);
    expect(matchWords(item, "negro remera")).toBe(true);
  });
  it("ignora mayúsculas y acentos", () => expect(matchWords("Vestido Néro", "NERO vestido")).toBe(true));
  it("exige todas las palabras", () => expect(matchWords(item, "remera azul")).toBe(false));
  it("sin texto, todo coincide", () => expect(matchWords(item, "  ")).toBe(true));
});
