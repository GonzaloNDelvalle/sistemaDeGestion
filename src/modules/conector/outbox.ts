import "server-only";
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { activeConnection, errorOf, webRequest, type ConnConfig, type WebReply } from "./client";
import { applyUpsertResponse } from "./publish";
import { backoffMinutes, GIVE_UP_MS, uuidFrom } from "./signing";

export type Tx = Prisma.TransactionClient;
export type StockRef = { type: "LOCAL_SALE" | "DIRECT_SALE" | "PURCHASE" | "ADJUSTMENT" | "RETURN" | "SALE_VOID" | "SHRINKAGE" | "COUNT"; id: string; number?: string };

export class WebConflict extends Error {}

/** Anota un envío a la web. Va dentro de la misma transacción que el cambio que lo origina. */
export async function enqueue(tx: Tx, type: "stock.take" | "stock.adjust" | "product.upsert", payload: Prisma.InputJsonValue, eventId: string = randomUUID()) {
  return tx.integrationEvent.create({ data: { direction: "OUT", type, eventId, payload } });
}

/** Despacha lo pendiente sin bloquear la respuesta al usuario. */
export const kickOutbox = () => after(async () => { try { await dispatchPending(); } catch (e) { console.error("outbox", e); } });

async function connectionOn(tx: Tx) {
  const c = await tx.connection.findUnique({ where: { id: "main" } });
  return !!c && c.isEnabled && c.type === "OL";
}

/** Variantes que existen en la web (tienen vínculo) y se sincronizan. */
async function linkedVariants(tx: Tx, ids: string[]) {
  if (!ids.length) return [];
  const links = await tx.externalLink.findMany({ where: { entityType: "VARIANT", localId: { in: ids } }, select: { localId: true } });
  const ok = new Set(links.map((l) => l.localId));
  const vs = await tx.variant.findMany({ where: { id: { in: [...ok] }, product: { syncToWeb: true } }, select: { id: true, sku: true } });
  return vs;
}

/** Diferencia de stock hacia la web (compra, ajuste, merma, devolución recibida, venta anulada). */
export async function queueStockAdjust(tx: Tx, reference: StockRef, lines: { variantId: string; delta: number }[], eventKey?: string) {
  if (!(await connectionOn(tx))) return;
  const sumBy = new Map<string, number>();
  for (const l of lines) sumBy.set(l.variantId, (sumBy.get(l.variantId) ?? 0) + l.delta);
  const vs = await linkedVariants(tx, [...sumBy.keys()]);
  const out = vs.map((v) => ({ sku: v.sku, delta: sumBy.get(v.id)! })).filter((l) => l.delta !== 0);
  if (!out.length) return;
  await enqueue(tx, "stock.adjust", { reference, lines: out }, eventKey ? uuidFrom(eventKey) : undefined);
}

/**
 * Venta en el local o por Instagram: la web descuenta la unidad antes de confirmar (flujo 2 del contrato).
 * - 200 → SYNCED. - 409 → se lanza WebConflict y la venta no se confirma.
 * - Web caída, lenta o con error de configuración → PENDING: la venta sale igual y el envío queda en la cola.
 */
export async function takeOnWeb(tx: Tx, reference: StockRef, lines: { variantId: string; qty: number }[], eventKey: string): Promise<"NOT_REQUIRED" | "SYNCED" | "PENDING"> {
  const cfg = await activeConnection(tx as unknown as typeof db);
  if (!cfg) return "NOT_REQUIRED";
  const qtyBy = new Map<string, number>();
  for (const l of lines) qtyBy.set(l.variantId, (qtyBy.get(l.variantId) ?? 0) + l.qty);
  const vs = await linkedVariants(tx, [...qtyBy.keys()]);
  if (!vs.length) return "NOT_REQUIRED";
  const payload = { reference, lines: vs.map((v) => ({ sku: v.sku, quantity: qtyBy.get(v.id)! })) };
  const eventId = uuidFrom(eventKey);
  const r = await webRequest(cfg, "POST", "/stock/take", payload, { eventId, timeoutMs: 6000 });
  if (r.kind === "http" && r.status === 200) {
    const done = { direction: "OUT" as const, type: "stock.take", eventId, payload, status: "SENT" as const, attempts: 1, httpStatus: 200, response: r.body as Prisma.InputJsonValue };
    await tx.integrationEvent.upsert({ where: { eventId }, create: done, update: { status: "SENT", httpStatus: 200, response: done.response, lastError: null } });
    return "SYNCED";
  }
  if (r.kind === "http" && r.status === 409) {
    const d = (r.body as { error?: { details?: { sku: string; available: number }[] } })?.error?.details ?? [];
    const names = d.map((x) => x.sku).join(", ");
    throw new WebConflict(`Esa prenda se vendió online hace un momento${names ? ` (${names})` : ""}. Actualizá el stock y probá de nuevo.`);
  }
  const wait = { direction: "OUT" as const, type: "stock.take", eventId, payload, status: "PENDING" as const, lastError: errorOf(r), nextAttemptAt: new Date(Date.now() + 60_000) };
  await tx.integrationEvent.upsert({ where: { eventId }, create: wait, update: { status: "PENDING", lastError: wait.lastError, nextAttemptAt: wait.nextAttemptAt } });
  return "PENDING";
}

/** Qué hacer con la respuesta de la web a un evento saliente. */
async function settle(ev: { id: string; type: string; payload: unknown; attempts: number; createdAt: Date }, r: WebReply) {
  if (r.kind === "http" && r.status === 200) {
    await db.integrationEvent.update({ where: { id: ev.id }, data: { status: "SENT", httpStatus: 200, response: r.body as Prisma.InputJsonValue, lastError: null } });
    if (ev.type === "stock.take") {
      const ref = (ev.payload as { reference?: { id?: string } }).reference;
      if (ref?.id) await db.sale.updateMany({ where: { id: ref.id, syncStatus: "PENDING" }, data: { syncStatus: "SYNCED" } });
    }
    if (ev.type === "product.upsert") await applyUpsertResponse(ev.payload as { externalKey: string }, r.body);
    return "ok" as const;
  }
  const msg = errorOf(r);
  if (r.kind === "http" && r.status >= 400 && r.status < 500) {
    // La web lo rechazó: reintentar no sirve. Queda para revisar y se avisa.
    await db.integrationEvent.update({ where: { id: ev.id }, data: { status: "NEEDS_REVIEW", httpStatus: r.status, response: r.body as Prisma.InputJsonValue, lastError: msg } });
    if (r.status === 401) await db.connection.update({ where: { id: "main" }, data: { status: "ERROR", lastError: "La web rechazó la firma: revisá que CONNECTOR_SECRET sea igual en los dos lados.", lastCheckAt: new Date() } });
    if (ev.type === "stock.take") {
      const ref = (ev.payload as { reference?: { id?: string; number?: string } }).reference;
      if (ref?.id && r.status === 409) await db.sale.updateMany({ where: { id: ref.id }, data: { syncStatus: "CONFLICT", needsReview: true, reviewNote: "Sobreventa: la web ya no tenía la prenda cuando se sincronizó esta venta." } });
    }
    return "review" as const;
  }
  // Falla temporal: se reintenta con espera creciente; a las 48 h se da por fallido.
  const expired = Date.now() - ev.createdAt.getTime() > GIVE_UP_MS;
  await db.integrationEvent.update({
    where: { id: ev.id },
    data: expired
      ? { status: "FAILED", lastError: msg, httpStatus: r.kind === "http" ? r.status : null }
      : { lastError: msg, httpStatus: r.kind === "http" ? r.status : null, nextAttemptAt: new Date(Date.now() + backoffMinutes(ev.attempts) * 60_000) },
  });
  return expired ? ("review" as const) : ("retry" as const);
}

function requestFor(ev: { type: string; payload: unknown }): { method: "POST" | "PUT"; path: string; body: unknown } {
  const p = ev.payload as Record<string, unknown>;
  if (ev.type === "stock.take") return { method: "POST", path: "/stock/take", body: p };
  if (ev.type === "stock.adjust") return { method: "POST", path: "/stock/adjust", body: p };
  if (ev.type === "product.upsert") return { method: "PUT", path: `/products/${encodeURIComponent(String(p.externalKey))}`, body: p.body };
  throw new Error(`Evento desconocido: ${ev.type}`);
}

/** Envía un evento (ya reclamado). */
async function sendOne(cfg: ConnConfig, ev: { id: string; type: string; eventId: string; payload: unknown; attempts: number; createdAt: Date }) {
  const q = requestFor(ev);
  const r = await webRequest(cfg, q.method, q.path, q.body, { eventId: ev.eventId });
  return settle(ev, r);
}

/**
 * Procesa la cola en orden. Si el evento más viejo todavía espera su turno de reintento, se corta ahí:
 * mandar los siguientes antes rompería el orden (por ejemplo, ajustar stock de un producto que aún no existe en la web).
 */
export async function dispatchPending(limit = 25): Promise<{ sent: number; review: number; waiting: boolean; off: boolean }> {
  const cfg = await activeConnection();
  if (!cfg) return { sent: 0, review: 0, waiting: false, off: true };
  let sent = 0, review = 0;
  for (let i = 0; i < limit; i++) {
    const head = await db.integrationEvent.findFirst({ where: { direction: "OUT", status: "PENDING" }, orderBy: { createdAt: "asc" } });
    if (!head) return { sent, review, waiting: false, off: false };
    if (head.nextAttemptAt.getTime() > Date.now()) return { sent, review, waiting: true, off: false };
    // Reserva del evento: si otro proceso lo está enviando, no se manda dos veces
    const claim = await db.integrationEvent.updateMany({ where: { id: head.id, status: "PENDING", attempts: head.attempts }, data: { attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + 2 * 60_000) } });
    if (claim.count === 0) return { sent, review, waiting: true, off: false };
    const res = await sendOne(cfg, { ...head, attempts: head.attempts + 1 });
    if (res === "ok") sent++;
    else if (res === "review") review++;
    else return { sent, review, waiting: true, off: false };
  }
  return { sent, review, waiting: false, off: false };
}
