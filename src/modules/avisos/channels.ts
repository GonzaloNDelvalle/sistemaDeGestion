import "server-only";
import * as webpush from "web-push";
import { Resend } from "resend";
import { db } from "@/lib/db";

// Canales de aviso: push (web-push con claves VAPID) y email (Resend). Los dos son opcionales:
// si falta la configuración, el aviso se salta sin romper la operación que lo originó.

export type PushPayload = { title: string; body: string; url?: string; tag?: string };
export type Audience = "ALL" | "OWNER";

const clean = (v?: string) => v?.trim() || "";
export const pushConfigured = () => !!(clean(process.env.VAPID_PUBLIC_KEY) && clean(process.env.VAPID_PRIVATE_KEY));
export const emailConfigured = () => !!(clean(process.env.RESEND_API_KEY) && clean(process.env.EMAIL_FROM));
export const vapidPublicKey = () => clean(process.env.VAPID_PUBLIC_KEY);

/** Los servicios de push piden un contacto (VAPID subject): se usa la dirección pública del sistema, nunca un email personal. */
function setup() {
  const site = clean(process.env.BETTER_AUTH_URL) || "https://localhost";
  webpush.setVapidDetails(site.startsWith("https://") ? site : "https://localhost", clean(process.env.VAPID_PUBLIC_KEY), clean(process.env.VAPID_PRIVATE_KEY));
}

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

/** Manda un push a un dispositivo. Devuelve "gone" si el dispositivo ya no existe (hay que borrarlo). */
export async function pushToSub(sub: Sub, payload: PushPayload): Promise<"ok" | "gone" | "error"> {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 12, urgency: "normal" });
    return "ok";
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) return "gone";
    console.error("push", code ?? e);
    return "error";
  }
}

/** Manda un push a los dispositivos de las personas elegidas. Devuelve cuántos llegaron. Limpia los dispositivos caídos. */
export async function sendPush(audience: Audience | { userId: string }, payload: PushPayload): Promise<{ sent: number; skipped?: string }> {
  if (!pushConfigured()) return { sent: 0, skipped: "Faltan las claves VAPID" };
  setup();
  const where = typeof audience === "object" ? { userId: audience.userId } : { user: { isActive: true, ...(audience === "OWNER" ? { role: "OWNER" as const } : {}) } };
  const subs = await db.pushSubscription.findMany({ where, select: { id: true, endpoint: true, p256dh: true, auth: true } });
  let sent = 0;
  const gone: string[] = [];
  const ok: string[] = [];
  await Promise.all(subs.map(async (s) => {
    const r = await pushToSub(s, payload);
    if (r === "ok") { sent++; ok.push(s.id); } else if (r === "gone") gone.push(s.id);
  }));
  if (gone.length) await db.pushSubscription.deleteMany({ where: { id: { in: gone } } });
  if (ok.length) await db.pushSubscription.updateMany({ where: { id: { in: ok } }, data: { lastUsedAt: new Date() } });
  return { sent };
}

/** Manda un email con Resend. No lanza: devuelve el motivo si no salió. */
export async function sendEmail(input: { to: string[]; subject: string; html: string; text: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!emailConfigured()) return { ok: false, error: "Falta configurar Resend (RESEND_API_KEY y EMAIL_FROM)" };
  if (!input.to.length) return { ok: false, error: "No hay a quién mandarlo" };
  try {
    const r = await new Resend(clean(process.env.RESEND_API_KEY)).emails.send({ from: clean(process.env.EMAIL_FROM), to: input.to, subject: input.subject, html: input.html, text: input.text });
    if (r.error) return { ok: false, error: r.error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo enviar" };
  }
}

/** A quién van los emails: la dirección elegida en Ajustes o, si falta, las dueñas activas. */
export async function emailRecipients(): Promise<string[]> {
  const s = await db.settings.findUniqueOrThrow({ where: { id: "main" }, select: { dailySummaryEmail: true } });
  if (s.dailySummaryEmail?.trim()) return [s.dailySummaryEmail.trim()];
  return (await db.user.findMany({ where: { role: "OWNER", isActive: true }, select: { email: true } })).map((u) => u.email);
}
