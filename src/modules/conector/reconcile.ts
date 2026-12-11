import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { activeConnection, API, errorOf, webRequest } from "./client";
import { processInbound } from "./inbound";

export type ReconDetail = {
  checkedAt: string; skusChecked: number;
  stockDiffs: { sku: string; system: number; web: number | null; pending: boolean }[];
  missingInWeb: string[]; unknownInSystem: string[];
  ordersWithoutSale: { id: string; number: string; paidAt: string | null; total: string | null }[];
  failedEvents: number; error?: string;
};

/** Control de diferencias: solo informa, nunca corrige solo. Lo corre el cron diario y el botón de Ajustes. */
export async function runReconciliation(): Promise<{ id: string; status: string; diffCount: number }> {
  const cfg = await activeConnection();
  const base: ReconDetail = { checkedAt: new Date().toISOString(), skusChecked: 0, stockDiffs: [], missingInWeb: [], unknownInSystem: [], ordersWithoutSale: [], failedEvents: 0 };
  const save = async (status: string, d: ReconDetail) => {
    const diffCount = d.stockDiffs.length + d.missingInWeb.length + d.unknownInSystem.length + d.ordersWithoutSale.length + d.failedEvents;
    const run = await db.reconciliationRun.create({ data: { status, diffCount, detail: d as unknown as Prisma.InputJsonValue } });
    return { id: run.id, status, diffCount };
  };
  if (!cfg) return save("ERROR", { ...base, error: "La conexión con la web está apagada o incompleta." });

  const snap = await webRequest(cfg, "GET", "/stock/snapshot", undefined, { timeoutMs: 20_000 });
  if (snap.kind !== "http" || snap.status !== 200) {
    await db.connection.update({ where: { id: "main" }, data: { status: "ERROR", lastError: errorOf(snap), lastCheckAt: new Date() } });
    return save("ERROR", { ...base, error: errorOf(snap) });
  }
  const items = ((snap.body as { items?: { sku: string; stock: number }[] })?.items ?? []);
  const web = new Map(items.map((i) => [i.sku.toUpperCase(), i.stock]));

  const links = await db.externalLink.findMany({ where: { entityType: "VARIANT" }, select: { localId: true } });
  const variants = await db.variant.findMany({ where: { id: { in: links.map((l) => l.localId) }, product: { syncToWeb: true } }, select: { sku: true, stock: true } });
  const pendingSkus = new Set<string>();
  const pend = await db.integrationEvent.findMany({ where: { direction: "OUT", status: "PENDING" }, select: { payload: true } });
  for (const p of pend) for (const l of ((p.payload as { lines?: { sku: string }[] })?.lines ?? [])) pendingSkus.add(l.sku.toUpperCase());

  const sys = new Set<string>();
  for (const v of variants) {
    const key = v.sku.toUpperCase();
    sys.add(key);
    if (!web.has(key)) { base.missingInWeb.push(v.sku); continue; }
    if (web.get(key) !== v.stock) base.stockDiffs.push({ sku: v.sku, system: v.stock, web: web.get(key)!, pending: pendingSkus.has(key) });
  }
  for (const k of web.keys()) if (!sys.has(k)) base.unknownInSystem.push(k);
  base.skusChecked = variants.length;

  // Órdenes pagadas en la web que no llegaron como venta
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const ord = await webRequest(cfg, "GET", `/orders?paidSince=${encodeURIComponent(since)}`, undefined, { timeoutMs: 20_000 });
  if (ord.kind === "http" && ord.status === 200) {
    const orders = ((ord.body as { orders?: { id: string; number?: string | number; paidAt?: string; totalAmount?: string }[] })?.orders ?? []);
    const have = new Set((await db.sale.findMany({ where: { externalOrderId: { in: orders.map((o) => o.id) } }, select: { externalOrderId: true } })).map((s) => s.externalOrderId));
    for (const o of orders) if (!have.has(o.id)) base.ordersWithoutSale.push({ id: o.id, number: String(o.number ?? ""), paidAt: o.paidAt ?? null, total: o.totalAmount ?? null });
  } else base.error = `No se pudieron leer las órdenes: ${errorOf(ord)}`;

  base.failedEvents = await db.integrationEvent.count({ where: { status: { in: ["FAILED", "NEEDS_REVIEW"] } } });
  await db.connection.update({ where: { id: "main" }, data: { status: base.error ? "ERROR" : "OK", lastError: base.error ?? null, lastCheckAt: new Date() } });
  const diffs = base.stockDiffs.length + base.missingInWeb.length + base.unknownInSystem.length + base.ordersWithoutSale.length + base.failedEvents;
  return save(base.error ? "ERROR" : diffs ? "DIFFERENCES" : "OK", base);
}

/** Crea las ventas de órdenes pagadas que no llegaron (mismo camino que `order.paid`). */
export async function recoverMissingOrders(): Promise<{ recovered: number; failed: number }> {
  const cfg = await activeConnection();
  if (!cfg) return { recovered: 0, failed: 0 };
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const ord = await webRequest(cfg, "GET", `/orders?paidSince=${encodeURIComponent(since)}`, undefined, { timeoutMs: 20_000 });
  if (ord.kind !== "http" || ord.status !== 200) return { recovered: 0, failed: 0 };
  const orders = ((ord.body as { orders?: { id: string }[] })?.orders ?? []);
  let recovered = 0, failed = 0;
  for (const o of orders) {
    if (await db.sale.findUnique({ where: { externalOrderId: o.id }, select: { id: true } })) continue;
    const eventId = `recover-${o.id}`;
    const out = await processInbound("order.paid", { type: "order.paid", order: o }, eventId);
    await db.integrationEvent.upsert({
      where: { eventId }, create: { direction: "IN", type: "order.paid", eventId, payload: { type: "order.paid", order: o } as unknown as Prisma.InputJsonValue, status: out.status === 200 ? (out.review ? "NEEDS_REVIEW" : "PROCESSED") : "NEEDS_REVIEW", httpStatus: out.status, response: out.body as Prisma.InputJsonValue },
      update: {},
    });
    if (out.status === 200) recovered++; else failed++;
  }
  return { recovered, failed };
}

export { API };
