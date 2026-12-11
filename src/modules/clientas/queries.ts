import "server-only";
import { db } from "@/lib/db";
import { CUSTOMER_PAGE, pageOf } from "@/lib/paging";
import { customerIdsMatching } from "@/lib/search";

export type CustomerRow = { id: string; name: string; phone: string | null; email: string | null; notes: string | null; isActive: boolean; balance: number; salesCount: number; spent: number; last: string | null };
export type CustomerFilters = { q: string; onlyBalance: boolean; inactive: boolean; page: string | string[] | undefined };

/** Una página de clientas; los totales de arriba son de todas. */
export async function getCustomers(f: CustomerFilters) {
  const [ids, withBalance] = await Promise.all([
    customerIdsMatching(f.q),
    f.onlyBalance ? db.customerCredit.groupBy({ by: ["customerId"], _sum: { amount: true }, having: { amount: { _sum: { gt: 0 } } } }) : Promise.resolve(null),
  ]);
  const where = {
    ...(f.inactive ? {} : { isActive: true }),
    ...(ids || withBalance ? { id: { in: ids && withBalance ? ids.filter((i) => withBalance.some((w) => w.customerId === i)) : (ids ?? withBalance!.map((w) => w.customerId)) } } : {}),
  };
  const [total, activeCount, allCredit] = await Promise.all([
    db.customer.count({ where }),
    db.customer.count({ where: { isActive: true } }),
    db.customerCredit.aggregate({ _sum: { amount: true } }),
  ]);
  const { page, pages } = pageOf(f.page, total, CUSTOMER_PAGE);
  const customers = await db.customer.findMany({ where, orderBy: { name: "asc" }, skip: (page - 1) * CUSTOMER_PAGE, take: CUSTOMER_PAGE });
  const pageIds = customers.map((c) => c.id);
  const [credits, sales] = await Promise.all([
    db.customerCredit.groupBy({ by: ["customerId"], where: { customerId: { in: pageIds } }, _sum: { amount: true } }),
    db.sale.groupBy({ by: ["customerId"], where: { status: "CONFIRMED", customerId: { in: pageIds } }, _count: true, _sum: { total: true }, _max: { createdAt: true } }),
  ]);
  const bal = new Map(credits.map((c) => [c.customerId, Number(c._sum.amount ?? 0)]));
  const sal = new Map(sales.map((s) => [s.customerId!, s]));
  const rows: CustomerRow[] = customers.map((c) => ({
    id: c.id, name: c.name, phone: c.phone, email: c.email, notes: c.notes, isActive: c.isActive, balance: bal.get(c.id) ?? 0,
    salesCount: sal.get(c.id)?._count ?? 0, spent: Number(sal.get(c.id)?._sum.total ?? 0), last: sal.get(c.id)?._max.createdAt?.toISOString() ?? null,
  }));
  return { rows, total, page, pages, activeCount, totalBalance: Number(allCredit._sum.amount ?? 0) };
}
