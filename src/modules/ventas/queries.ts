import "server-only";
import { db } from "@/lib/db";
import type { Role } from "@/lib/session";
import { effectiveCash } from "./pricing";

export type SaleVariant = { id: string; sku: string; name: string; category: string; size: string; color: string | null; hex: string | null; cash: number; noSurcharge: boolean; stock: number; min: number };
export type SaleMethod = { id: string; name: string; list: boolean; feePercent: number; onlyStore: boolean; isStoreCredit: boolean };
export type SaleChannel = { id: string; name: string; kind: "STORE" | "DIRECT" };
export type SaleCustomer = { id: string; name: string; balance: number };

/** Todo lo que necesita la pantalla Venta. Nunca incluye costos. Las comisiones solo se envían a la dueña. */
export async function getSaleData(role: Role) {
  const [s, variants, methods, channels, customers, credits] = await Promise.all([
    db.settings.findUniqueOrThrow({ where: { id: "main" } }),
    db.variant.findMany({
      where: { isActive: true, product: { status: "ACTIVE" } },
      orderBy: [{ product: { name: "asc" } }, { size: { sortOrder: "asc" } }],
      include: { product: { include: { category: { include: { parent: true } } } }, size: true, color: true },
    }),
    db.paymentMethod.findMany({ where: { isActive: true, isSystem: false }, orderBy: { sortOrder: "asc" } }),
    db.salesChannel.findMany({ where: { isActive: true, kind: { not: "WEB" } }, orderBy: { id: "asc" } }),
    db.customer.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    db.customerCredit.groupBy({ by: ["customerId"], _sum: { amount: true } }),
  ]);
  const bal = new Map(credits.map((c) => [c.customerId, Number(c._sum.amount ?? 0)]));
  const owner = role === "OWNER";
  const order = ["Local", "Instagram"];
  return {
    surcharge: Number(s.listSurchargePercent),
    canSeeFees: owner,
    maxDiscount: owner ? 100 : Number(s.sellerMaxDiscount),
    variants: variants.map<SaleVariant>((v) => ({
      id: v.id, sku: v.sku, name: v.product.name,
      category: v.product.category.parent ? `${v.product.category.parent.name} › ${v.product.category.name}` : v.product.category.name,
      size: v.size.name, color: v.color?.name ?? null, hex: v.color?.hexCode ?? null,
      cash: effectiveCash(Number(v.product.cashPrice), v.cashPriceOverride ? Number(v.cashPriceOverride) : null, Number(v.product.discountPercentage)),
      noSurcharge: v.product.noSurcharge, stock: v.stock, min: v.minStock ?? s.defaultMinStock,
    })),
    methods: methods.map<SaleMethod>((m) => ({ id: m.id, name: m.name, list: m.priceType === "LIST", feePercent: owner ? Number(m.feePercent) : 0, onlyStore: m.onlyStore, isStoreCredit: m.isStoreCredit })),
    channels: channels.map<SaleChannel>((c) => ({ id: c.id, name: c.name, kind: c.kind as "STORE" | "DIRECT" })).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)),
    customers: customers.map<SaleCustomer>((c) => ({ id: c.id, name: c.name, balance: bal.get(c.id) ?? 0 })),
  };
}
