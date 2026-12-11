import "server-only";
import { db } from "@/lib/db";

export type CustomerRow = { id: string; name: string; phone: string | null; email: string | null; notes: string | null; isActive: boolean; balance: number; salesCount: number; spent: number; last: string | null };

export async function getCustomers(): Promise<CustomerRow[]> {
  const [customers, credits, sales] = await Promise.all([
    db.customer.findMany({ orderBy: { name: "asc" } }),
    db.customerCredit.groupBy({ by: ["customerId"], _sum: { amount: true } }),
    db.sale.groupBy({ by: ["customerId"], where: { status: "CONFIRMED", customerId: { not: null } }, _count: true, _sum: { total: true }, _max: { createdAt: true } }),
  ]);
  const bal = new Map(credits.map((c) => [c.customerId, Number(c._sum.amount ?? 0)]));
  const sal = new Map(sales.map((s) => [s.customerId!, s]));
  return customers.map((c) => ({
    id: c.id, name: c.name, phone: c.phone, email: c.email, notes: c.notes, isActive: c.isActive, balance: bal.get(c.id) ?? 0,
    salesCount: sal.get(c.id)?._count ?? 0, spent: Number(sal.get(c.id)?._sum.total ?? 0), last: sal.get(c.id)?._max.createdAt?.toISOString() ?? null,
  }));
}
