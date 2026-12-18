import "server-only";
import { db } from "@/lib/db";
import { categoryLabel, categoryWhere } from "@/lib/categories";
import type { Role } from "@/lib/session";
import { customerIdsMatching, variantIdsMatching } from "@/lib/search";
import { effectiveCash } from "./pricing";

export type SaleVariant = { id: string; sku: string; name: string; category: string; size: string; color: string | null; hex: string | null; cash: number; noSurcharge: boolean; stock: number; min: number };
export type SaleMethod = { id: string; name: string; list: boolean; feePercent: number; onlyStore: boolean; isStoreCredit: boolean };
export type SaleChannel = { id: string; name: string; kind: "STORE" | "DIRECT" };
export type SaleCustomer = { id: string; name: string; balance: number };

/** Todo lo que necesita la pantalla Venta. Nunca incluye costos. Las comisiones solo se envían a la dueña. */
export async function getSaleData(role: Role) {
  const [s, variants, categories, methods, channels] = await Promise.all([
    db.settings.findUniqueOrThrow({ where: { id: "main" } }),
    findSaleVariants({ q: "", cat: "", inStockOnly: false }),
    db.category.findMany({ where: { OR: [{ products: { some: { status: "ACTIVE" } } }, { children: { some: { products: { some: { status: "ACTIVE" } } } } }] }, include: { parent: true } }),
    db.paymentMethod.findMany({ where: { isActive: true, isSystem: false }, orderBy: { sortOrder: "asc" } }),
    db.salesChannel.findMany({ where: { isActive: true, kind: { not: "WEB" } }, orderBy: { id: "asc" } }),
  ]);
  const owner = role === "OWNER";
  const order = ["Local", "Instagram"];
  return {
    surcharge: Number(s.listSurchargePercent),
    canSeeFees: owner,
    maxDiscount: owner ? 100 : Number(s.sellerMaxDiscount),
    variants,
    categories: categories.map((c) => ({ id: c.id, label: categoryLabel(c) })).sort((a, b) => a.label.localeCompare(b.label, "es")),
    methods: methods.map<SaleMethod>((m) => ({ id: m.id, name: m.name, list: m.priceType === "LIST", feePercent: owner ? Number(m.feePercent) : 0, onlyStore: m.onlyStore, isStoreCredit: m.isStoreCredit })),
    channels: channels.map<SaleChannel>((c) => ({ id: c.id, name: c.name, kind: c.kind as "STORE" | "DIRECT" })).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)),
  };
}

/** Busca variantes en el servidor (de a pocas): el catálogo completo nunca viaja al navegador. Sin costos. */
export async function findSaleVariants({ q, cat, inStockOnly, take = 40 }: { q: string; cat: string; inStockOnly: boolean; take?: number }): Promise<SaleVariant[]> {
  const [s, ids] = await Promise.all([db.settings.findUniqueOrThrow({ where: { id: "main" } }), variantIdsMatching(q)]);
  const variants = await db.variant.findMany({
    where: {
      isActive: true, product: { status: "ACTIVE", ...categoryWhere(cat) },
      ...(ids ? { id: { in: ids } } : {}), ...(inStockOnly ? { stock: { gt: 0 } } : {}),
    },
    orderBy: [{ product: { name: "asc" } }, { size: { sortOrder: "asc" } }], take,
    include: { product: { include: { category: { include: { parent: true } } } }, size: true, color: true },
  });
  return variants.map<SaleVariant>((v) => ({
    id: v.id, sku: v.sku, name: v.product.name,
    category: categoryLabel(v.product.category),
    size: v.size.name, color: v.color?.name ?? null, hex: v.color?.hexCode ?? null,
    cash: effectiveCash(Number(v.product.cashPrice), v.cashPriceOverride ? Number(v.cashPriceOverride) : null, Number(v.product.discountPercentage)),
    noSurcharge: v.product.noSurcharge, stock: v.stock, min: v.minStock ?? s.defaultMinStock,
  }));
}

export async function findCustomers(q: string): Promise<SaleCustomer[]> {
  const ids = await customerIdsMatching(q);
  const list = await db.customer.findMany({ where: { isActive: true, ...(ids ? { id: { in: ids } } : {}) }, orderBy: { name: "asc" }, take: 6 });
  const credits = await db.customerCredit.groupBy({ by: ["customerId"], where: { customerId: { in: list.map((c) => c.id) } }, _sum: { amount: true } });
  const bal = new Map(credits.map((c) => [c.customerId, Number(c._sum.amount ?? 0)]));
  return list.map((c) => ({ id: c.id, name: c.name, balance: bal.get(c.id) ?? 0 }));
}
