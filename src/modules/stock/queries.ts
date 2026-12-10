import "server-only";
import { db } from "@/lib/db";
import type { Role } from "@/lib/session";

export type StockRow = {
  id: string; sku: string; product: string; category: string; size: string; color: string | null; hex: string | null;
  stock: number; min: number; web: boolean; cost: number | null; // cost solo para la dueña
};

/** La vendedora ve el stock para consultar: nunca se le envían costos. */
export async function getStock(role: Role) {
  const [s, variants] = await Promise.all([
    db.settings.findUniqueOrThrow({ where: { id: "main" } }),
    db.variant.findMany({
      where: { isActive: true, product: { status: "ACTIVE" } },
      orderBy: [{ product: { name: "asc" } }, { size: { sortOrder: "asc" } }],
      include: { product: { include: { category: { include: { parent: true } } } }, size: true, color: true },
    }),
  ]);
  const rows: StockRow[] = variants.map((v) => ({
    id: v.id, sku: v.sku, product: v.product.name,
    category: v.product.category.parent ? `${v.product.category.parent.name} › ${v.product.category.name}` : v.product.category.name,
    size: v.size.name, color: v.color?.name ?? null, hex: v.color?.hexCode ?? null,
    stock: v.stock, min: v.minStock ?? s.defaultMinStock, web: v.product.syncToWeb,
    cost: role === "OWNER" && v.avgCost ? Number(v.avgCost) : null,
  }));
  return { rows, canSeeCosts: role === "OWNER" };
}

export async function getHistory(variantId: string) {
  const m = await db.stockMovement.findMany({ where: { variantId }, orderBy: { createdAt: "desc" }, take: 50 });
  return m.map((x) => ({ id: x.id, type: x.type, delta: x.delta, after: x.stockAfter, note: x.note, at: x.createdAt.toISOString() }));
}
