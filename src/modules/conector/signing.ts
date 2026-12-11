import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** Firma y chequeo del conector (contrato v1, sección 2). Funciones puras: se prueban sin red ni base. */
export const MAX_SKEW_SECONDS = 300;
export const GIVE_UP_MS = 48 * 60 * 60 * 1000;

export const signatureOf = (secret: string, timestamp: string | number, signedText: string) =>
  "sha256=" + createHmac("sha256", secret).update(`${timestamp}.${signedText}`).digest("hex");

export type VerifyResult = "ok" | "INVALID_SIGNATURE" | "STALE_TIMESTAMP";

/** `signedText` es el body crudo (POST/PUT) o `ruta?query` (GET). */
export function verifySignature(a: { secret: string; timestamp: string | null; signature: string | null; signedText: string; nowSeconds?: number }): VerifyResult {
  if (!a.timestamp || !a.signature || !/^\d{9,12}$/.test(a.timestamp)) return "INVALID_SIGNATURE";
  const now = a.nowSeconds ?? Math.floor(Date.now() / 1000);
  const expected = Buffer.from(signatureOf(a.secret, a.timestamp, a.signedText));
  const got = Buffer.from(a.signature);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return "INVALID_SIGNATURE";
  return Math.abs(now - Number(a.timestamp)) > MAX_SKEW_SECONDS ? "STALE_TIMESTAMP" : "ok";
}

/** UUID con forma de v4 sacado de un texto: el mismo texto da siempre el mismo id (reenviar no duplica). */
export function uuidFrom(seed: string): string {
  const h = createHash("sha256").update(seed).digest("hex");
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Espera antes del intento número `attempts`: 1, 2, 4, 8… minutos, tope 1 hora. */
export const backoffMinutes = (attempts: number) => Math.min(2 ** Math.max(0, attempts - 1), 60);
