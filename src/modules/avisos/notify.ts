import "server-only";
import { db } from "@/lib/db";
import { ars } from "@/lib/money";
import { startOfDayAR } from "@/lib/dates";
import type { ReconDetail } from "@/modules/conector/reconcile";
import { emailRecipients, sendEmail, sendPush, type Audience, type PushPayload } from "./channels";
import { buildDiffEmail, buildSummaryEmail, dayKeyAR, summaryDue, type SummaryData } from "./format";

// Todos los avisos son "mejor esfuerzo": si algo falla se registra y la operación que lo originó sigue igual.

/** Reserva el aviso: devuelve false si ya se mandó (la clave es única). */
async function claim(key: string): Promise<boolean> {
  try { await db.notificationLog.create({ data: { key } }); return true; } catch { return false; }
}
const safe = async (label: string, fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { console.error(`aviso ${label}`, e); } };

const prefs = () => db.settings.findUniqueOrThrow({ where: { id: "main" }, select: { pushStock: true, pushWebSale: true, pushWebIssue: true, emailDaily: true, emailDiffs: true, dailySummaryHour: true, defaultMinStock: true, brandName: true, primaryColor: true } });

async function push(audience: Audience, p: PushPayload) { return sendPush(audience, p); }

/** Después de vender o ajustar stock: avisa de las prendas que quedaron agotadas o por debajo del mínimo (una vez por día y prenda). */
export function notifyStockChange(variantIds: string[]) {
  return safe("stock", async () => {
    const s = await prefs();
    if (!s.pushStock || !variantIds.length) return;
    const vs = await db.variant.findMany({ where: { id: { in: variantIds }, isActive: true, product: { status: "ACTIVE" } }, select: { id: true, stock: true, minStock: true, size: true, product: { select: { name: true } } } });
    const day = dayKeyAR();
    for (const v of vs) {
      const min = v.minStock ?? s.defaultMinStock;
      const state = v.stock <= 0 ? "out" : v.stock <= min ? "low" : null;
      if (!state || !(await claim(`stock-${state}:${v.id}:${day}`))) continue;
      await push("ALL", {
        title: state === "out" ? "Prenda agotada" : "Stock bajo",
        body: state === "out" ? `${v.product.name} (${v.size.name}) se quedó sin stock.` : `${v.product.name} (${v.size.name}): quedan ${v.stock}.`,
        url: state === "out" ? "/stock?est=out" : "/stock?est=low", tag: `stock-${v.id}`,
      });
    }
  });
}

/** Venta que entró desde la web (orden pagada). */
export function notifyWebSale(saleId: string) {
  return safe("venta web", async () => {
    const s = await prefs();
    const sale = await db.sale.findUnique({ where: { id: saleId }, select: { number: true, total: true, needsReview: true, reviewNote: true, createdAt: true } });
    if (!sale || !(await claim(`web-sale:${saleId}`))) return;
    if (s.pushWebSale) await push("OWNER", { title: "Venta en la web", body: `${sale.number} por ${ars(Number(sale.total))}.`, url: "/ventas", tag: `web-${saleId}` });
    if (sale.needsReview && s.pushWebIssue) await push("OWNER", { title: "Venta web para revisar", body: sale.reviewNote?.slice(0, 120) || `${sale.number} necesita revisión.`, url: "/ventas", tag: `web-review-${saleId}` });
  });
}

/** Algo de la web que necesita a la dueña (sobreventa, pago sin stock, devolución). */
export function notifyWebIssue(key: string, body: string) {
  return safe("web", async () => {
    const s = await prefs();
    if (!s.pushWebIssue || !(await claim(`web-issue:${key}`))) return;
    await push("OWNER", { title: "Revisá la web", body, url: "/ajustes", tag: `web-issue-${key}` });
  });
}

/** Resumen del día. */
export async function summaryData(): Promise<SummaryData> {
  const since = startOfDayAR(0);
  const [st, sales, returns, toCheck, variants, review, webEvents] = await Promise.all([
    prefs(),
    db.sale.findMany({ where: { status: "CONFIRMED", createdAt: { gte: since } }, select: { total: true, channel: { select: { name: true } } } }),
    db.return.aggregate({ where: { createdAt: { gte: since }, status: { not: "CANCELLED" } }, _sum: { refundAmount: true } }),
    db.return.count({ where: { status: "PENDING_RECEIPT" } }),
    db.variant.findMany({ where: { isActive: true, product: { status: "ACTIVE" } }, select: { stock: true, minStock: true, size: true, product: { select: { name: true } } } }),
    db.sale.count({ where: { needsReview: true } }),
    db.integrationEvent.count({ where: { status: { in: ["NEEDS_REVIEW", "FAILED"] } } }),
  ]);
  const by = new Map<string, { name: string; count: number; total: number }>();
  for (const x of sales) { const c = by.get(x.channel.name) ?? { name: x.channel.name, count: 0, total: 0 }; c.count++; c.total += Number(x.total); by.set(x.channel.name, c); }
  const rows = variants.map((v) => ({ name: v.product.name, size: v.size.name, stock: v.stock, min: v.minStock ?? st.defaultMinStock }));
  const low = rows.filter((r) => r.stock > 0 && r.stock <= r.min).sort((a, b) => a.stock - b.stock);
  return {
    brand: st.brandName, color: st.primaryColor, url: (process.env.BETTER_AUTH_URL ?? "").replace(/\/+$/, ""), day: dayKeyAR(), salesCount: sales.length, salesTotal: sales.reduce((a, x) => a + Number(x.total), 0), byChannel: [...by.values()],
    refunded: Number(returns._sum.refundAmount ?? 0), returnsToCheck: toCheck, outOfStock: rows.filter((r) => r.stock <= 0).length, lowStock: low.length, lowList: low.slice(0, 10),
    webToReview: review + webEvents,
  };
}

/** Lo llama el cron frecuente: manda el resumen una vez por día, desde la hora elegida en Ajustes. */
export async function sendDailySummaryIfDue(now = new Date()): Promise<{ sent: boolean; reason?: string }> {
  const s = await prefs();
  if (!s.emailDaily) return { sent: false, reason: "apagado" };
  const key = `daily:${dayKeyAR(now)}`;
  const done = !!(await db.notificationLog.findUnique({ where: { key } }));
  if (!summaryDue(now, s.dailySummaryHour, done)) return { sent: false, reason: done ? "ya enviado" : "todavía no es la hora" };
  if (!(await claim(key))) return { sent: false, reason: "ya enviado" };
  const r = await sendEmail({ to: await emailRecipients(), ...buildSummaryEmail(await summaryData()) });
  if (!r.ok) { await db.notificationLog.delete({ where: { key } }).catch(() => {}); return { sent: false, reason: r.error }; } // se reintenta en el próximo pasada
  return { sent: true };
}

/** Control diario con diferencias o error: push a la dueña y email (una vez por corrida cada uno). */
export async function sendDiffAlert(run: { id: string; status: string; diffCount: number }): Promise<{ sent: boolean; reason?: string }> {
  if (run.status === "OK") return { sent: false, reason: "sin diferencias" };
  const s = await prefs();
  const row = await db.reconciliationRun.findUnique({ where: { id: run.id }, select: { detail: true } });
  const d = (row?.detail ?? {}) as Partial<ReconDetail>;
  const base = (process.env.BETTER_AUTH_URL ?? "").replace(/\/+$/, "");
  const mail = buildDiffEmail({ brand: s.brandName, color: s.primaryColor, status: run.status, diffCount: run.diffCount, error: d.error, stockDiffs: d.stockDiffs?.length ?? 0, missingInWeb: d.missingInWeb?.length ?? 0, unknownInSystem: d.unknownInSystem?.length ?? 0, ordersWithoutSale: d.ordersWithoutSale?.length ?? 0, failedEvents: d.failedEvents ?? 0, url: `${base}/ajustes` });
  if (s.pushWebIssue && (await claim(`diff-push:${run.id}`))) await push("OWNER", { title: mail.subject, body: "Mirá el detalle en Ajustes → Conexión web.", url: "/ajustes", tag: "recon" });
  if (!s.emailDiffs) return { sent: false, reason: "email apagado" };
  if (!(await claim(`diff:${run.id}`))) return { sent: false, reason: "ya enviado" };
  const r = await sendEmail({ to: await emailRecipients(), ...mail });
  if (!r.ok) { await db.notificationLog.delete({ where: { key: `diff:${run.id}` } }).catch(() => {}); return { sent: false, reason: r.error }; }
  return { sent: true };
}

/** Limpieza: el registro de avisos solo sirve para no repetir en el día. */
export async function pruneLog() { await db.notificationLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 14 * 86400_000) } } }); }
