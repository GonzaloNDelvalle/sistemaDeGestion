import { describe, expect, it } from "vitest";
import { parseNum } from "./number";

describe("parseNum (formato argentino)", () => {
  it.each([
    ["15000", 15000],
    ["15.000", 15000], // el error grave: antes quedaba en 15
    ["1.500", 1500],
    ["1.234.567", 1234567],
    ["15.000,50", 15000.5],
    ["15,5", 15.5],
    ["19,5", 19.5],
    ["19.5", 19.5],
    ["0,5", 0.5],
    ["0.500", 0.5],
    ["$ 12.500", 12500],
    [" 7 ", 7],
    ["0", 0],
    [12.5, 12.5],
  ])("%s → %s", (input, out) => expect(parseNum(input)).toBe(out));

  it.each(["", "  ", "abc", "-5", "1,2,3", "1.50.000", "12a", "1,500,000", "1.000,00,1"])("rechaza %j", (input) => expect(parseNum(input)).toBeNull());

  it("rechaza null, undefined, NaN y negativos", () => {
    expect(parseNum(null)).toBeNull();
    expect(parseNum(undefined)).toBeNull();
    expect(parseNum(NaN)).toBeNull();
    expect(parseNum(-1)).toBeNull();
  });
});
