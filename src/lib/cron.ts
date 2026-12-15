import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Los crons son direcciones HTTP protegidas con CRON_SECRET (`Authorization: Bearer …`). Sirven con cualquier programador de tareas. */
export function cronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || secret.length < 16) return false;
  const got = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim());
  const want = Buffer.from(secret);
  return got.length === want.length && timingSafeEqual(got, want);
}
