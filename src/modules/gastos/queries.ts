import "server-only";
import { db } from "@/lib/db";

export type ExpenseRow = { id: string; date: string; category: string; amount: number; isFixed: boolean; description: string | null };

/** `month` = "AAAA-MM" en hora argentina. */
export function monthRange(month: string): { from: Date; to: Date; month: string } {
  const ar = new Date(Date.now() - 3 * 3600_000);
  const m = /^(\d{4})-(\d{2})$/.exec(month) && Number(month.slice(5)) >= 1 && Number(month.slice(5)) <= 12 ? month : `${ar.getUTCFullYear()}-${String(ar.getUTCMonth() + 1).padStart(2, "0")}`;
  const y = Number(m.slice(0, 4)), mo = Number(m.slice(5)) - 1;
  return { from: new Date(Date.UTC(y, mo, 1, 3)), to: new Date(Date.UTC(y, mo + 1, 1, 3)), month: m };
}

export async function getGastos(monthRaw: string) {
  const { from, to, month } = monthRange(monthRaw);
  const [list, categories] = await Promise.all([
    db.expense.findMany({ where: { voidedAt: null, date: { gte: from, lt: to } }, orderBy: { date: "desc" }, include: { category: true } }),
    db.expenseCategory.findMany({ orderBy: { name: "asc" } }),
  ]);
  const rows: ExpenseRow[] = list.map((e) => ({ id: e.id, date: e.date.toISOString(), category: e.category.name, amount: Number(e.amount), isFixed: e.isFixed, description: e.description }));
  const fixed = rows.filter((r) => r.isFixed).reduce((a, r) => a + r.amount, 0);
  const total = rows.reduce((a, r) => a + r.amount, 0);
  return { month, rows, categories: categories.map((c) => ({ id: c.id, name: c.name })), fixed, variable: total - fixed, total };
}
