import "server-only";
import { db } from "@/lib/db";
import { COMPRAS_PAGE, COSTOS_PAGE, pageOf } from "@/lib/paging";
import { variantIdsMatching } from "@/lib/search";

export type PurchaseRow = {
  id: string; date: string; supplier: string | null; units: number; total: number; extra: number; status: "RECEIVED" | "CANCELLED"; notes: string | null; cancelReason: string | null;
  lines: { product: string; size: string; color: string | null; qty: number; unitCost: number; landed: number }[];
};

export async function getCompras(pageRaw: string | string[] | undefined) {
  const [total, suppliers] = await Promise.all([db.purchase.count(), db.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } })]);
  const { page, pages } = pageOf(pageRaw, total, COMPRAS_PAGE);
  const list = await db.purchase.findMany({
    orderBy: { date: "desc" }, skip: (page - 1) * COMPRAS_PAGE, take: COMPRAS_PAGE,
    include: { supplier: true, lines: { include: { variant: { include: { product: true, size: true, color: true } } } } },
  });
  const rows: PurchaseRow[] = list.map((p) => ({
    id: p.id, date: p.date.toISOString(), supplier: p.supplier?.name ?? null, units: p.lines.reduce((a, l) => a + l.quantity, 0),
    total: Number(p.total), extra: Number(p.extraCosts), status: p.status, notes: p.notes, cancelReason: p.cancelReason,
    lines: p.lines.map((l) => ({ product: l.variant.product.name, size: l.variant.size.name, color: l.variant.color?.name ?? null, qty: l.quantity, unitCost: Number(l.unitCost), landed: Number(l.landedUnitCost) })),
  }));
  return { rows, suppliers, total, page, pages };
}

export type CostRow = { id: string; productId: string; sku: string; product: string; size: string; color: string | null; stock: number; avg: number | null; repl: number | null };

/** Variantes con su costo, para cargarlo a mano en el stock que ya existe. */
export async function getCosts(f: { q: string; sin: boolean; page: string | string[] | undefined }) {
  const ids = await variantIdsMatching(f.q);
  const where = { isActive: true, product: { status: "ACTIVE" as const }, ...(ids ? { id: { in: ids } } : {}), ...(f.sin ? { avgCost: null } : {}) };
  const base = { isActive: true, product: { status: "ACTIVE" as const } };
  const [total, all, withCost] = await Promise.all([db.variant.count({ where }), db.variant.count({ where: base }), db.variant.count({ where: { ...base, avgCost: { not: null } } })]);
  const { page, pages } = pageOf(f.page, total, COSTOS_PAGE);
  const vs = await db.variant.findMany({
    where, orderBy: [{ product: { name: "asc" } }, { size: { sortOrder: "asc" } }], skip: (page - 1) * COSTOS_PAGE, take: COSTOS_PAGE,
    include: { product: true, size: true, color: true },
  });
  const rows: CostRow[] = vs.map((v) => ({
    id: v.id, productId: v.productId, sku: v.sku, product: v.product.name, size: v.size.name, color: v.color?.name ?? null, stock: v.stock,
    avg: v.avgCost ? Number(v.avgCost) : null, repl: v.replacementCost ? Number(v.replacementCost) : null,
  }));
  return { rows, total, page, pages, all, withCost };
}
