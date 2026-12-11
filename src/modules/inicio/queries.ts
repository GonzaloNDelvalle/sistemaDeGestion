import "server-only";
import { startOfDayAR } from "@/lib/dates";
import { db } from "@/lib/db";
import type { Role } from "@/lib/session";

async function stockState() {
  const [s, variants] = await Promise.all([
    db.settings.findUniqueOrThrow({ where: { id: "main" }, select: { defaultMinStock: true } }),
    db.variant.findMany({ where: { isActive: true, product: { status: "ACTIVE" } }, select: { id: true, stock: true, minStock: true, sku: true, size: true, product: { select: { name: true } } } }),
  ]);
  const rows = variants.map((v) => ({ id: v.id, name: v.product.name, size: v.size.name, sku: v.sku, stock: v.stock, min: v.minStock ?? s.defaultMinStock }));
  return { out: rows.filter((r) => r.stock <= 0), low: rows.filter((r) => r.stock > 0 && r.stock <= r.min) };
}

/** Avisos de la campanita: stock agotado o bajo y devoluciones por recibir. */
export async function getAlerts(): Promise<{ title: string; sub: string }[]> {
  const [{ out, low }, pending, webReview, webSales, waiting] = await Promise.all([
    stockState(), db.return.count({ where: { status: "PENDING_RECEIPT" } }),
    db.integrationEvent.count({ where: { status: { in: ["NEEDS_REVIEW", "FAILED"] } } }),
    db.sale.count({ where: { needsReview: true } }),
        db.integrationEvent.count({ where: { direction: "OUT", status: "PENDING", attempts: { gt: 0 } } }),
  ]);
  const list: { title: string; sub: string }[] = [];
  if (out.length) list.push({ title: `${out.length} ${out.length === 1 ? "prenda agotada" : "prendas agotadas"}`, sub: "Mirá Stock → Agotado" });
  if (low.length) list.push({ title: `${low.length} con stock bajo`, sub: "Mirá Stock → Stock bajo" });
  if (pending) list.push({ title: `${pending} ${pending === 1 ? "devolución para recibir" : "devoluciones para recibir"}`, sub: "Cambios y devoluciones" });
  if (webReview) list.push({ title: `${webReview} ${webReview === 1 ? "aviso con la web para revisar" : "avisos con la web para revisar"}`, sub: "Ajustes → Conexión web" });
  if (webSales) list.push({ title: `${webSales} ${webSales === 1 ? "venta web para revisar" : "ventas web para revisar"}`, sub: "Ajustes → Conexión web" });
  if (waiting) list.push({ title: `${waiting} ${waiting === 1 ? "envío a la web esperando" : "envíos a la web esperando"}`, sub: "Se reintenta solo: la web no respondió" });
  return list;
}

export async function getHome(role: Role) {
  const since = startOfDayAR(0);
  const [sales, pays, returnsToday, pending, st] = await Promise.all([
    db.sale.findMany({ where: { status: "CONFIRMED", createdAt: { gte: since } }, select: { total: true } }),
    db.salePayment.findMany({ where: { sale: { status: "CONFIRMED", createdAt: { gte: since } }, method: { isSystem: false } }, select: { amount: true, method: { select: { name: true } } } }),
    role === "OWNER" ? db.return.aggregate({ where: { createdAt: { gte: since }, status: { not: "CANCELLED" } }, _sum: { refundAmount: true } }) : Promise.resolve(null),
    db.return.count({ where: { status: "PENDING_RECEIPT" } }),
    stockState(),
  ]);
  const byMethod = new Map<string, number>();
  for (const p of pays) byMethod.set(p.method.name, (byMethod.get(p.method.name) ?? 0) + Number(p.amount));
  return {
    count: sales.length,
    collected: pays.reduce((a, p) => a + Number(p.amount), 0),
    byMethod: [...byMethod].sort((a, b) => b[1] - a[1]),
    refundedToday: returnsToday ? Number(returnsToday._sum.refundAmount ?? 0) : null,
    pending, out: st.out.length, low: st.low.slice(0, 8), lowTotal: st.low.length,
    outList: st.out.slice(0, 8),
  };
}
