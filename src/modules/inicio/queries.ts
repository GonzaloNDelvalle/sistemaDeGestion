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

export type Alert = { title: string; sub: string; href?: string; tone?: "bad" | "warn" };

const n = (c: number, one: string, many: string) => `${c} ${c === 1 ? one : many}`;

/** Avisos de la campanita. Se calculan con el estado de hoy: desaparecen solos cuando se resuelve lo que avisan. Costos y márgenes solo para la dueña. */
export async function getAlerts(role: Role): Promise<Alert[]> {
  const owner = role === "OWNER";
  const [{ out, low }, pending, webReview, webSales, waiting, lastRun, noCost, lowMargin] = await Promise.all([
    stockState(), db.return.count({ where: { status: "PENDING_RECEIPT" } }),
    owner ? db.integrationEvent.count({ where: { status: { in: ["NEEDS_REVIEW", "FAILED"] } } }) : Promise.resolve(0),
    owner ? db.sale.count({ where: { needsReview: true } }) : Promise.resolve(0),
    owner ? db.integrationEvent.count({ where: { direction: "OUT", status: "PENDING", attempts: { gt: 0 } } }) : Promise.resolve(0),
    owner ? db.reconciliationRun.findFirst({ orderBy: { createdAt: "desc" }, select: { status: true, diffCount: true } }) : Promise.resolve(null),
    owner ? db.variant.count({ where: { isActive: true, product: { status: "ACTIVE" }, stock: { gt: 0 }, avgCost: null } }) : Promise.resolve(0),
    owner ? marginAlerts() : Promise.resolve(0),
  ]);
  const list: Alert[] = [];
  if (out.length) list.push({ title: n(out.length, "prenda agotada", "prendas agotadas"), sub: "Mirá Stock → Agotado", href: "/stock?est=out", tone: "bad" });
  if (low.length) list.push({ title: `${low.length} con stock bajo`, sub: "Mirá Stock → Stock bajo", href: "/stock?est=low", tone: "warn" });
  if (pending) list.push({ title: n(pending, "devolución para recibir", "devoluciones para recibir"), sub: "Cambios y devoluciones", href: "/cambios" });
  if (webReview) list.push({ title: n(webReview, "aviso con la web para revisar", "avisos con la web para revisar"), sub: "Ajustes → Conexión web", href: "/ajustes", tone: "warn" });
  if (webSales) list.push({ title: n(webSales, "venta web para revisar", "ventas web para revisar"), sub: "Algo no cerró (producto o medio de pago)", href: "/ventas", tone: "warn" });
  if (waiting) list.push({ title: n(waiting, "envío a la web esperando", "envíos a la web esperando"), sub: "Se reintenta solo: la web no respondió", href: "/ajustes" });
  if (lastRun && lastRun.status !== "OK") list.push({ title: lastRun.status === "ERROR" ? "El control diario con la web falló" : n(lastRun.diffCount, "diferencia con la web", "diferencias con la web"), sub: "Último control diario · Ajustes → Conexión web", href: "/ajustes", tone: "bad" });
  if (lowMargin) list.push({ title: n(lowMargin, "variante con margen bajo", "variantes con margen bajo"), sub: "Revisá los precios en la Calculadora", href: "/calculadora", tone: "warn" });
  if (noCost) list.push({ title: n(noCost, "variante con stock y sin costo", "variantes con stock y sin costo"), sub: "Sin costo no se calcula la ganancia · Compras y costos", href: "/compras?vista=costos&sin=1" });
  return list;
}

/** Variantes con costo cargado cuyo margen (sobre el precio efectivo, sin comisiones) está por debajo del aviso de Ajustes. */
async function marginAlerts(): Promise<number> {
  const rows = await db.$queryRaw<{ c: bigint }[]>`
    SELECT COUNT(*) AS c FROM "Variant" v
    JOIN "Product" p ON p."id" = v."productId" JOIN "Settings" s ON s."id" = 'main'
    WHERE v."isActive" AND p."status" = 'ACTIVE' AND v."stock" > 0 AND v."avgCost" IS NOT NULL
      AND COALESCE(v."cashPriceOverride", p."cashPrice") * (1 - p."discountPercentage" / 100) > 0
      AND 1 - v."avgCost" / (COALESCE(v."cashPriceOverride", p."cashPrice") * (1 - p."discountPercentage" / 100)) < s."lowMarginPercent" / 100`;
  return Number(rows[0]?.c ?? 0);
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
