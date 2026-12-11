import { describe, expect, it } from "vitest";
import { backoffMinutes, signatureOf, uuidFrom, verifySignature } from "./signing";

const secret = "s".repeat(32);
const now = 1_800_000_000;

describe("firma del conector", () => {
  it("acepta una firma correcta", () => {
    const body = '{"a":1}';
    expect(verifySignature({ secret, timestamp: String(now), signature: signatureOf(secret, now, body), signedText: body, nowSeconds: now })).toBe("ok");
  });
  it("rechaza si cambia el body, la clave o falta algo", () => {
    const sig = signatureOf(secret, now, "x");
    expect(verifySignature({ secret, timestamp: String(now), signature: sig, signedText: "y", nowSeconds: now })).toBe("INVALID_SIGNATURE");
    expect(verifySignature({ secret: "otra".repeat(10), timestamp: String(now), signature: sig, signedText: "x", nowSeconds: now })).toBe("INVALID_SIGNATURE");
    expect(verifySignature({ secret, timestamp: null, signature: sig, signedText: "x", nowSeconds: now })).toBe("INVALID_SIGNATURE");
    expect(verifySignature({ secret, timestamp: String(now), signature: "sha256=zz", signedText: "x", nowSeconds: now })).toBe("INVALID_SIGNATURE");
  });
  it("rechaza si la hora difiere más de 5 minutos", () => {
    const sig = signatureOf(secret, now - 301, "x");
    expect(verifySignature({ secret, timestamp: String(now - 301), signature: sig, signedText: "x", nowSeconds: now })).toBe("STALE_TIMESTAMP");
    const ok = signatureOf(secret, now - 299, "x");
    expect(verifySignature({ secret, timestamp: String(now - 299), signature: ok, signedText: "x", nowSeconds: now })).toBe("ok");
  });
  it("en GET se firma la ruta con la query", () => {
    const t = "/api/connector/v1/stock?skus=A,B";
    expect(verifySignature({ secret, timestamp: String(now), signature: signatureOf(secret, now, t), signedText: t, nowSeconds: now })).toBe("ok");
  });
});

describe("ids y reintentos", () => {
  it("uuidFrom es estable, con forma de v4 y distinto por semilla", () => {
    expect(uuidFrom("a")).toBe(uuidFrom("a"));
    expect(uuidFrom("a")).not.toBe(uuidFrom("b"));
    expect(uuidFrom("a")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it("la espera crece 1, 2, 4… y topa en 60 minutos", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 20].map(backoffMinutes)).toEqual([1, 2, 4, 8, 16, 32, 60, 60, 60]);
  });
});
