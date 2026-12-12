"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";

export type Result = { ok: true } | { ok: false; error: string };

const schema = z.object({
  categoryId: z.string().nullable(),
  newCategory: z.string().trim().max(60).nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Poné la fecha"),
  amount: z.number({ error: "Poné el monto" }).positive("El monto tiene que ser mayor a 0").max(1_000_000_000),
  isFixed: z.boolean(),
  description: z.string().trim().max(200).nullable(),
});

export async function createExpense(input: unknown): Promise<Result> {
  const me = await requireRole("OWNER");
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  const d = p.data;
  let categoryId = d.categoryId;
  if (!categoryId) {
    if (!d.newCategory) return { ok: false, error: "Elegí una categoría o creá una nueva." };
    const found = await db.expenseCategory.findFirst({ where: { name: { equals: d.newCategory, mode: "insensitive" } } });
    categoryId = (found ?? (await db.expenseCategory.create({ data: { name: d.newCategory } }))).id;
  } else if (!(await db.expenseCategory.findUnique({ where: { id: categoryId }, select: { id: true } }))) return { ok: false, error: "La categoría no existe." };
  await db.expense.create({ data: { categoryId, date: new Date(`${d.date}T15:00:00.000Z`), amount: d.amount, isFixed: d.isFixed, description: d.description || null, userId: me.id } });
  return { ok: true };
}

/** Un gasto no se borra: se anula y deja de contar en Ganancias. */
export async function voidExpense(id: string): Promise<Result> {
  await requireRole("OWNER");
  const r = await db.expense.updateMany({ where: { id, voidedAt: null }, data: { voidedAt: new Date() } });
  return r.count ? { ok: true } : { ok: false, error: "El gasto no existe o ya estaba anulado." };
}
