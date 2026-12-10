import "server-only";
import { db } from "@/lib/db";

export type ProductRow = {
  id: string; name: string; categoryId: string; category: string; cashPrice: number; discount: number; noSurcharge: boolean; syncToWeb: boolean; archived: boolean; notes: string;
  variants: { id: string; sku: string; sizeId: string; size: string; colorId: string | null; color: string | null; hex: string | null; priceOverride: number | null; stock: number; minStock: number | null; hasCost: boolean }[];
};

export async function getProductos() {
  const [s, products, categories, sizes, colors] = await Promise.all([
    db.settings.findUniqueOrThrow({ where: { id: "main" } }),
    db.product.findMany({ orderBy: { name: "asc" }, include: { category: { include: { parent: true } }, variants: { orderBy: { size: { sortOrder: "asc" } }, include: { size: true, color: true } } } }),
    db.category.findMany({ include: { parent: true }, orderBy: { name: "asc" } }),
    db.size.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.color.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);
  const rows: ProductRow[] = products.map((p) => ({
    id: p.id, name: p.name, categoryId: p.categoryId, category: p.category.parent ? `${p.category.parent.name} › ${p.category.name}` : p.category.name,
    cashPrice: Number(p.cashPrice), discount: Number(p.discountPercentage), noSurcharge: p.noSurcharge, syncToWeb: p.syncToWeb, archived: p.status === "ARCHIVED", notes: p.notes ?? "",
    variants: p.variants.map((v) => ({ id: v.id, sku: v.sku, sizeId: v.sizeId, size: v.size.name, colorId: v.colorId, color: v.color?.name ?? null, hex: v.color?.hexCode ?? null,
      priceOverride: v.cashPriceOverride ? Number(v.cashPriceOverride) : null, stock: v.stock, minStock: v.minStock, hasCost: v.avgCost != null })),
  }));
  return {
    rows,
    options: {
      categories: categories.map((c) => ({ id: c.id, label: c.parent ? `${c.parent.name} › ${c.name}` : c.name })).sort((a, b) => a.label.localeCompare(b.label, "es")),
      sizes: sizes.map((x) => ({ id: x.id, name: x.name })), colors: colors.map((x) => ({ id: x.id, name: x.name, hex: x.hexCode })),
    },
    surcharge: Number(s.listSurchargePercent), rounding: s.priceRounding, defaultMin: s.defaultMinStock,
  };
}
