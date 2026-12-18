import "server-only";
import { db } from "@/lib/db";
import { categoryLabel, categoryWhere } from "@/lib/categories";
import { pageOf, STOCK_PAGE } from "@/lib/paging";
import { variantIdsMatching } from "@/lib/search";
import type { Role } from "@/lib/session";

export type StockRow = {
  id: string; sku: string; product: string; category: string; size: string; color: string | null; hex: string | null;
  stock: number; min: number; web: boolean; cost: number | null; // cost solo para la dueña
};

export type StockFilters = { q: string; cat: string; est: string; page: string | string[] | undefined };

/** La vendedora ve el stock para consultar: nunca se le envían costos. Una página por vez; los totales son de todo el stock. */
export async function getStock(role: Role, f: StockFilters) {
  const owner = role === "OWNER";
  const [s, ids, categories] = await Promise.all([
    db.settings.findUniqueOrThrow({ where: { id: "main" } }),
    variantIdsMatching(f.q),
    db.category.findMany({ where: { OR: [{ products: { some: {} } }, { children: { some: { products: { some: {} } } } }] }, include: { parent: true } }),
  ]);
  const def = s.defaultMinStock;
  const base = { isActive: true, product: { status: "ACTIVE" as const } };
  const low = { stock: { gt: 0 }, OR: [{ minStock: null, stock: { lte: def } }, { minStock: { not: null }, stock: { lte: db.variant.fields.minStock } }] };
  const where = {
    ...base,
    ...(ids ? { id: { in: ids } } : {}),
    ...(f.cat ? { product: { status: "ACTIVE" as const, ...categoryWhere(f.cat) } } : {}),
    ...(f.est === "out" ? { stock: { lte: 0 } } : f.est === "low" ? low : {}),
  };
  const [total, units, outN, lowN, cost] = await Promise.all([
    db.variant.count({ where }),
    db.variant.aggregate({ where: base, _sum: { stock: true } }),
    db.variant.count({ where: { ...base, stock: { lte: 0 } } }),
    db.variant.count({ where: { ...base, ...low } }),
    owner ? db.$queryRaw<{ value: unknown; withCost: bigint; all: bigint }[]>`
      SELECT COALESCE(SUM(v."stock" * v."avgCost"), 0) AS value, COUNT(v."avgCost") AS "withCost", COUNT(*) AS "all"
      FROM "Variant" v JOIN "Product" p ON p."id" = v."productId" WHERE v."isActive" AND p."status" = 'ACTIVE'` : Promise.resolve(null),
  ]);
  const { page, pages } = pageOf(f.page, total, STOCK_PAGE);
  const variants = await db.variant.findMany({
    where, orderBy: [{ product: { name: "asc" } }, { size: { sortOrder: "asc" } }], skip: (page - 1) * STOCK_PAGE, take: STOCK_PAGE,
    include: { product: { include: { category: { include: { parent: true } } } }, size: true, color: true },
  });
  const rows: StockRow[] = variants.map((v) => ({
    id: v.id, sku: v.sku, product: v.product.name,
    category: categoryLabel(v.product.category),
    size: v.size.name, color: v.color?.name ?? null, hex: v.color?.hexCode ?? null,
    stock: v.stock, min: v.minStock ?? def, web: v.product.syncToWeb,
    cost: owner && v.avgCost ? Number(v.avgCost) : null,
  }));
  const c = cost?.[0];
  return {
    rows, total, page, pages, canSeeCosts: owner,
    categories: categories.map((x) => ({ id: x.id, label: categoryLabel(x) })).sort((a, b) => a.label.localeCompare(b.label, "es")),
    kpis: { units: units._sum.stock ?? 0, low: lowN, out: outN, value: c ? Number(c.value) : 0, withCost: c ? Number(c.withCost) : 0, all: c ? Number(c.all) : 0 },
  };
}

export async function getHistory(variantId: string) {
  const m = await db.stockMovement.findMany({ where: { variantId }, orderBy: { createdAt: "desc" }, take: 50 });
  return m.map((x) => ({ id: x.id, type: x.type, delta: x.delta, after: x.stockAfter, note: x.note, at: x.createdAt.toISOString() }));
}
