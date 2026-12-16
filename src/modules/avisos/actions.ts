"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole, requireUser } from "@/lib/session";
import { emailConfigured, emailRecipients, pushConfigured, sendEmail, sendPush } from "./channels";
import { buildSummaryEmail } from "./format";
import { summaryData } from "./notify";

export type Result = { ok: true; info?: string } | { ok: false; error: string };

const subSchema = z.object({
  endpoint: z.url().max(1000).refine((u) => u.startsWith("https://"), "El dispositivo no es válido"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) }),
});

/** Guarda el dispositivo de quien tiene la sesión abierta. Si el mismo dispositivo ya estaba con otra persona, pasa a esta. */
export async function subscribePush(input: unknown, userAgent: string): Promise<Result> {
  const me = await requireUser();
  if (!pushConfigured()) return { ok: false, error: "Los avisos al celular todavía no están configurados en el servidor." };
  const p = subSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "El dispositivo no es válido" };
  await db.pushSubscription.upsert({
    where: { endpoint: p.data.endpoint },
    create: { userId: me.id, endpoint: p.data.endpoint, p256dh: p.data.keys.p256dh, auth: p.data.keys.auth, userAgent: userAgent.slice(0, 200) },
    update: { userId: me.id, p256dh: p.data.keys.p256dh, auth: p.data.keys.auth, userAgent: userAgent.slice(0, 200) },
  });
  return { ok: true };
}

export async function unsubscribePush(endpoint: string): Promise<Result> {
  const me = await requireUser();
  await db.pushSubscription.deleteMany({ where: { endpoint, userId: me.id } });
  return { ok: true };
}

/** Manda un aviso de prueba a los dispositivos de quien lo pide. */
export async function sendTestPush(): Promise<Result> {
  const me = await requireUser();
  const r = await sendPush({ userId: me.id }, { title: "Aviso de prueba", body: "Si ves esto, los avisos funcionan en este dispositivo.", url: "/", tag: "test" });
  if (r.skipped) return { ok: false, error: r.skipped };
  return r.sent ? { ok: true, info: `Enviado a ${r.sent} ${r.sent === 1 ? "dispositivo" : "dispositivos"}` } : { ok: false, error: "No hay ningún dispositivo activado en tu cuenta (o el aviso no pudo entregarse)." };
}

const alertSchema = z.object({
  pushStock: z.boolean(), pushWebSale: z.boolean(), pushWebIssue: z.boolean(), emailDaily: z.boolean(), emailDiffs: z.boolean(),
  dailySummaryHour: z.number().int().min(0).max(23),
  dailySummaryEmail: z.string().trim().toLowerCase().max(120).refine((v) => v === "" || z.email().safeParse(v).success, "Email inválido"),
});

export async function saveAlertSettings(input: unknown): Promise<Result> {
  await requireRole("OWNER");
  const p = alertSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  await db.settings.update({ where: { id: "main" }, data: { ...p.data, dailySummaryEmail: p.data.dailySummaryEmail || null } });
  return { ok: true };
}

/** Manda un resumen de ejemplo (con los datos de hoy) para ver cómo llega el email. */
export async function sendTestEmail(): Promise<Result> {
  await requireRole("OWNER");
  if (!emailConfigured()) return { ok: false, error: "El email todavía no está configurado en el servidor (Resend)." };
  const to = await emailRecipients();
  const r = await sendEmail({ to, ...buildSummaryEmail(await summaryData()) });
  return r.ok ? { ok: true, info: `Enviado a ${to.join(", ")}` } : { ok: false, error: r.error };
}
