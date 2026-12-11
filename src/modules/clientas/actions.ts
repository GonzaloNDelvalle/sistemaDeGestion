"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole, requireUser } from "@/lib/session";
import { findDuplicate } from "./dedupe";

export type Result = { ok: true } | { ok: false; error: string };

const schema = z.object({
  id: z.string().nullable(),
  name: z.string().trim().min(2, "Poné el nombre").max(80),
  phone: z.string().trim().max(40),
  email: z.string().trim().max(120).refine((v) => v === "" || z.email().safeParse(v).success, "Email inválido"),
  notes: z.string().trim().max(300),
});

export async function saveCustomer(input: unknown): Promise<Result> {
  await requireUser();
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  const d = p.data;
  const dup = await findDuplicate(d.name, d.phone, d.id ?? undefined);
  if (dup) return { ok: false, error: `Ya existe una clienta con ese nombre o teléfono: ${dup}.` };
  const data = { name: d.name, phone: d.phone || null, email: d.email || null, notes: d.notes || null };
  if (d.id) await db.customer.update({ where: { id: d.id }, data });
  else await db.customer.create({ data });
  return { ok: true };
}

export async function setCustomerActive(id: string, active: boolean): Promise<Result> {
  await requireRole("OWNER");
  await db.customer.update({ where: { id }, data: { isActive: active } });
  return { ok: true };
}

export type CustomerDetail = {
  credits: { id: string; at: string; amount: number; note: string | null; type: string }[];
  sales: { id: string; number: string; at: string; total: number; voided: boolean }[];
};

/** Saldo a favor (movimientos) y últimas compras de una clienta. */
export async function getCustomerDetail(id: string): Promise<CustomerDetail> {
  await requireUser();
  const [credits, sales] = await Promise.all([
    db.customerCredit.findMany({ where: { customerId: id }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.sale.findMany({ where: { customerId: id }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, number: true, createdAt: true, total: true, status: true } }),
  ]);
  return {
    credits: credits.map((c) => ({ id: c.id, at: c.createdAt.toISOString(), amount: Number(c.amount), note: c.note, type: c.type })),
    sales: sales.map((s) => ({ id: s.id, number: s.number, at: s.createdAt.toISOString(), total: Number(s.total), voided: s.status === "VOIDED" })),
  };
}
