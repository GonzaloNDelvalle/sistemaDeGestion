"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole, requireUser } from "@/lib/session";
import { findDuplicate } from "./dedupe";
import { revalidatePath } from "next/cache";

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

/** Todos los datos que el sistema tiene de una clienta, para entregárselos si los pide (Ley 25.326). Solo la dueña. */
export async function exportCustomerData(id: string): Promise<{ ok: true; json: string; name: string } | { ok: false; error: string }> {
  await requireRole("OWNER");
  const c = await db.customer.findUnique({
    where: { id },
    include: {
      credits: { orderBy: { createdAt: "asc" } },
      sales: { orderBy: { createdAt: "asc" }, include: { lines: { include: { variant: { include: { product: true, size: true, color: true } } } }, payments: { include: { method: true } } } },
      returns: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!c) return { ok: false, error: "No encontré a la clienta." };
  const data = {
    generadoEl: new Date().toISOString(),
    clienta: { nombre: c.name, telefono: c.phone, email: c.email, notas: c.notes, activa: c.isActive, alta: c.createdAt },
    saldoAFavor: c.credits.map((x) => ({ fecha: x.createdAt, importe: Number(x.amount), tipo: x.type, nota: x.note })),
    compras: c.sales.map((s) => ({
      numero: s.number, fecha: s.createdAt, estado: s.status, total: Number(s.total),
      prendas: s.lines.map((l) => ({ producto: l.variant.product.name, talle: l.variant.size.name, color: l.variant.color?.name ?? null, cantidad: l.quantity, total: Number(l.lineTotal) })),
      pagos: s.payments.map((p) => ({ medio: p.method.name, importe: Number(p.amount) })),
    })),
    devoluciones: c.returns.map((r) => ({ numero: r.number, fecha: r.createdAt, tipo: r.kind, estado: r.status, importe: Number(r.amount), motivo: r.reason })),
  };
  return { ok: true, json: JSON.stringify(data, null, 2), name: c.name };
}

/** Borra los datos personales de una clienta pero conserva sus ventas (las necesita la contabilidad). Solo la dueña; con saldo a favor no se puede. */
export async function anonymizeCustomer(id: string): Promise<Result> {
  await requireRole("OWNER");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${id} FOR UPDATE`;
    const bal = await tx.customerCredit.aggregate({ where: { customerId: id }, _sum: { amount: true } });
    if (Number(bal._sum.amount ?? 0) > 0.5) return { ok: false as const, error: "Todavía tiene saldo a favor. Primero usalo o ajustalo, así no se pierde plata sin querer." };
    const pend = await tx.return.count({ where: { customerId: id, status: "PENDING_RECEIPT" } });
    if (pend > 0) return { ok: false as const, error: "Tiene una devolución por recibir. Recibila o cancelala primero." };
    await tx.customer.update({ where: { id }, data: { name: "Clienta eliminada", phone: null, email: null, notes: null, isActive: false } });
    return { ok: true as const };
  }).then((r) => { if (r.ok) revalidatePath("/clientas"); return r; });
}

/** Une dos fichas de la misma persona: las ventas, devoluciones y el saldo de `fromId` pasan a `intoId`, y `fromId` desaparece. Solo la dueña. */
export async function mergeCustomers(intoId: string, fromId: string): Promise<Result> {
  const me = await requireRole("OWNER");
  if (intoId === fromId) return { ok: false, error: "Elegí dos fichas distintas." };
  return db.$transaction(async (tx) => {
    const [a, b] = [intoId, fromId].sort();
    await tx.$queryRaw`SELECT id FROM "Customer" WHERE id IN (${a}, ${b}) ORDER BY id FOR UPDATE`;
    const [into, from] = await Promise.all([tx.customer.findUnique({ where: { id: intoId } }), tx.customer.findUnique({ where: { id: fromId } })]);
    if (!into || !from) return { ok: false as const, error: "No encontré una de las fichas." };
    await tx.sale.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } });
    await tx.return.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } });
    await tx.customerCredit.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } });
    await tx.customer.update({ where: { id: intoId }, data: { phone: into.phone ?? from.phone, email: into.email ?? from.email, notes: [into.notes, from.notes].filter(Boolean).join(" · ") || null } });
    await tx.customer.delete({ where: { id: fromId } });
    void me;
    return { ok: true as const };
  }).then((r) => { if (r.ok) revalidatePath("/clientas"); return r; });
}
