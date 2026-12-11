"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { activeConnection, connectorSecret, errorOf, webRequest } from "./client";
import { dispatchPending, kickOutbox } from "./outbox";
import { publishCatalog } from "./publish";
import { recoverMissingOrders, runReconciliation } from "./reconcile";

export type Result = { ok: true; message?: string } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });
const done = (message?: string): Result => { revalidatePath("/ajustes"); return { ok: true, message }; };

const connSchema = z.object({
  type: z.enum(["OL", "NONE"]),
  baseUrl: z.string().trim().max(200),
  isEnabled: z.boolean(),
});

/** Guarda a qué web se conecta este sistema. La clave compartida NO se guarda acá: va en CONNECTOR_SECRET. */
export async function saveConnection(input: unknown): Promise<Result> {
  await requireRole("OWNER");
  const p = connSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Datos inválidos");
  const d = p.data;
  if (d.type === "NONE") {
    await db.connection.upsert({ where: { id: "main" }, create: { id: "main", type: "NONE", isEnabled: false }, update: { type: "NONE", isEnabled: false, status: "UNKNOWN", lastError: null } });
    return done("Sin web conectada.");
  }
  let url: URL;
  try { url = new URL(d.baseUrl); } catch { return fail("La dirección de la web no es válida (ej.: https://mitienda.com)."); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !local) return fail("La dirección debe empezar con https:// (http solo se permite para pruebas en esta computadora).");
  if (d.isEnabled && !connectorSecret()) return fail("Falta la variable CONNECTOR_SECRET (32 caracteres o más) en el servidor. Cargala y reiniciá antes de activar la conexión.");
  const baseUrl = `${url.protocol}//${url.host}`;
  await db.connection.upsert({
    where: { id: "main" },
    create: { id: "main", type: "OL", baseUrl, isEnabled: d.isEnabled },
    update: { type: "OL", baseUrl, isEnabled: d.isEnabled, status: "UNKNOWN", lastError: null },
  });
  if (d.isEnabled) kickOutbox();
  return done(d.isEnabled ? "Conexión activada." : "Conexión guardada (apagada).");
}

/** Prueba firmada contra la web: confirma dirección, clave compartida y hora. */
export async function testConnection(): Promise<Result> {
  await requireRole("OWNER");
  const cfg = await activeConnection();
  if (!cfg) return fail("Primero guardá la dirección y activá la conexión (y cargá CONNECTOR_SECRET).");
  const r = await webRequest(cfg, "GET", "/stock?skus=__ping__", undefined, { timeoutMs: 8000 });
  const ok = r.kind === "http" && r.status === 200;
  await db.connection.update({ where: { id: "main" }, data: { status: ok ? "OK" : "ERROR", lastCheckAt: new Date(), lastError: ok ? null : errorOf(r) } });
  revalidatePath("/ajustes");
  return ok ? { ok: true, message: "La web respondió bien y aceptó la firma." } : fail(r.kind === "http" && r.status === 401 ? "La web rechazó la firma: CONNECTOR_SECRET tiene que ser igual en los dos lados." : errorOf(r));
}

export async function savePaymentMap(externalKey: string, methodId: string | null): Promise<Result> {
  await requireRole("OWNER");
  const key = z.string().trim().min(3).max(80).safeParse(externalKey);
  if (!key.success) return fail("Clave inválida");
  if (!methodId) await db.webPaymentMap.deleteMany({ where: { externalKey: key.data } });
  else {
    if (!(await db.paymentMethod.findUnique({ where: { id: methodId }, select: { id: true } }))) return fail("El medio de pago no existe");
    await db.webPaymentMap.upsert({ where: { externalKey: key.data }, create: { externalKey: key.data, methodId }, update: { methodId } });
  }
  return done();
}

export async function publishCatalogAction(): Promise<Result> {
  await requireRole("OWNER");
  if (!(await activeConnection())) return fail("La conexión con la web está apagada.");
  const r = await publishCatalog();
  kickOutbox();
  return done(`${r.queued} productos en cola para subir a la web. Quedan como borrador hasta que los publiques allá.`);
}

export async function dispatchNowAction(): Promise<Result> {
  await requireRole("OWNER");
  if (!(await activeConnection())) return fail("La conexión con la web está apagada.");
  const r = await dispatchPending(100);
  return done(r.waiting ? `Enviados ${r.sent}. Hay envíos esperando para reintentar.` : `Enviados ${r.sent}.`);
}

/** Vuelve a poner en cola un evento que quedó para revisar o fallido. */
export async function retryEvent(id: string): Promise<Result> {
  await requireRole("OWNER");
  const r = await db.integrationEvent.updateMany({ where: { id, direction: "OUT", status: { in: ["NEEDS_REVIEW", "FAILED"] } }, data: { status: "PENDING", attempts: 0, nextAttemptAt: new Date(), lastError: null } });
  if (r.count === 0) return fail("Ese evento ya no se puede reintentar.");
  kickOutbox();
  return done("Evento en cola de nuevo.");
}

/** La dueña lo miró y lo resolvió a mano: deja de molestar en las alertas. */
export async function resolveEvent(id: string): Promise<Result> {
  await requireRole("OWNER");
  await db.integrationEvent.updateMany({ where: { id, status: { in: ["NEEDS_REVIEW", "FAILED"] } }, data: { status: "RESOLVED" } });
  return done();
}

export async function resolveSaleReview(saleId: string): Promise<Result> {
  await requireRole("OWNER");
  await db.sale.updateMany({ where: { id: saleId, needsReview: true }, data: { needsReview: false, syncStatus: "SYNCED" } });
  return done();
}

export async function runReconciliationAction(): Promise<Result> {
  await requireRole("OWNER");
  const r = await runReconciliation();
  revalidatePath("/ajustes");
  return r.status === "ERROR" ? fail("No se pudo completar el control. Mirá el detalle.") : { ok: true, message: r.diffCount ? `Control hecho: ${r.diffCount} diferencias para revisar.` : "Control hecho: todo coincide." };
}

export async function recoverOrdersAction(): Promise<Result> {
  await requireRole("OWNER");
  const r = await recoverMissingOrders();
  return done(`Ventas recuperadas: ${r.recovered}${r.failed ? ` · con problemas: ${r.failed}` : ""}.`);
}
