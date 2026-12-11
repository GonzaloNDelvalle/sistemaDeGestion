"use server";
import { kickOutbox, queueStockAdjust } from "@/modules/conector/outbox";
import { z } from "zod";
import { startOfDayAR } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireRole, requireUser } from "@/lib/session";

/* ===== Listado de ventas ===== */
export type SaleRow = {
  id: string; number: string; at: string; channel: string; customer: string | null; seller: string;
  total: number; discountPercent: number; discountReason: string | null; notes: string | null;
  status: "CONFIRMED" | "VOIDED"; voidReason: string | null; voidedAt: string | null; isExchange: boolean; hasReturns: boolean; historical: boolean;
  pay: { method: string; amount: number }[];
  lines: { name: string; size: string; color: string | null; qty: number; total: number }[];
};

const filterSchema = z.object({
  days: z.number().int().min(1).max(3650),
  channelId: z.string().max(40).nullable(),
  q: z.string().trim().max(60),
  includeVoided: z.boolean(),
});

/** Ventas de los últimos `days` días (1 = hoy), las 150 más recientes. Nunca incluye costos. */
export async function listSales(input: unknown): Promise<SaleRow[]> {
  await requireUser();
  const p = filterSchema.safeParse(input);
  if (!p.success) return [];
  const f = p.data;
  const sales = await db.sale.findMany({
    where: {
      createdAt: { gte: startOfDayAR(f.days - 1) },
      ...(f.channelId ? { channelId: f.channelId } : {}),
      ...(f.includeVoided ? {} : { status: "CONFIRMED" }),
      ...(f.q ? { OR: [{ number: { contains: f.q, mode: "insensitive" } }, { customer: { name: { contains: f.q, mode: "insensitive" } } }] } : {}),
    },
    orderBy: { createdAt: "desc" }, take: 150,
    include: {
      channel: true, customer: true, seller: { select: { name: true } }, exchangeFor: { select: { id: true } },
      returns: { where: { status: { not: "CANCELLED" } }, select: { id: true } },
      payments: { include: { method: true } },
      lines: { include: { variant: { include: { product: true, size: true, color: true } } } },
    },
  });
  return sales.map((s) => ({
    id: s.id, number: s.number, at: s.createdAt.toISOString(), channel: s.channel.name, customer: s.customer?.name ?? null, seller: s.seller.name,
    total: Number(s.total), discountPercent: Number(s.discountPercent), discountReason: s.discountReason, notes: s.notes,
    status: s.status, voidReason: s.voidReason, voidedAt: s.voidedAt?.toISOString() ?? null,
    isExchange: !!s.exchangeFor, hasReturns: s.returns.length > 0, historical: s.isHistorical,
    pay: s.payments.map((x) => ({ method: x.method.name, amount: Number(x.amount) })),
    lines: s.lines.map((l) => ({ name: l.variant.product.name, size: l.variant.size.name, color: l.variant.color?.name ?? null, qty: l.quantity, total: Number(l.lineTotal) })),
  }));
}

/* ===== Anular una venta ===== */
class VoidError extends Error {}
const voidSchema = z.object({ saleId: z.string().min(1), reason: z.string().trim().min(3, "Contá el motivo (mínimo 3 letras)").max(160) });

/** Anula una venta (solo la dueña): devuelve el stock y el saldo a favor usado. No se puede si ya tiene devoluciones o es la venta de un cambio. */
export async function voidSale(input: unknown): Promise<{ ok: true; number: string } | { ok: false; error: string }> {
  const me = await requireRole("OWNER");
  const p = voidSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  try {
    const number = await db.$transaction(async (tx) => {
      const sale = await tx.sale.findUnique({
        where: { id: p.data.saleId },
        include: { channel: true, exchangeFor: { select: { number: true } }, returns: { where: { status: { not: "CANCELLED" } }, select: { number: true } }, lines: true, payments: { include: { method: true } } },
      });
      if (!sale) throw new VoidError("La venta no existe.");
      if (sale.status === "VOIDED") throw new VoidError("La venta ya estaba anulada.");
      if (sale.isHistorical) throw new VoidError("Las ventas importadas de la planilla no se anulan.");
      if (sale.channel.kind === "WEB") throw new VoidError("Las ventas de la web se anulan desde la web.");
      if (sale.exchangeFor) throw new VoidError(`Es la venta de un cambio (${sale.exchangeFor.number}): no se puede anular sola.`);
      if (sale.returns.length) throw new VoidError(`Ya tiene devoluciones (${sale.returns.map((r) => r.number).join(", ")}): no se puede anular.`);

      // Se marca primero: si dos personas anulan a la vez, solo una pasa
      const claimed = await tx.sale.updateMany({ where: { id: sale.id, status: "CONFIRMED" }, data: { status: "VOIDED", voidedAt: new Date(), voidReason: p.data.reason, voidedById: me.id } });
      if (claimed.count === 0) throw new VoidError("La venta ya estaba anulada.");

      for (const l of sale.lines) {
        const v = await tx.variant.update({ where: { id: l.variantId }, data: { stock: { increment: l.quantity } }, select: { stock: true } });
        await tx.stockMovement.create({ data: { variantId: l.variantId, delta: l.quantity, type: "SALE_VOID", stockAfter: v.stock, unitCost: l.unitCost, refType: "Sale", refId: sale.id, userId: me.id, note: `${sale.number} anulada: ${p.data.reason}` } });
      }
      await queueStockAdjust(tx, { type: "SALE_VOID", id: sale.id, number: sale.number }, sale.lines.map((l) => ({ variantId: l.variantId, delta: l.quantity })));
      const creditBack = sale.payments.filter((x) => x.method.isStoreCredit).reduce((a, x) => a + Number(x.amount), 0);
      if (creditBack > 0 && sale.customerId) {
        await tx.customerCredit.create({ data: { customerId: sale.customerId, amount: creditBack, type: "SALE_VOID", refType: "Sale", refId: sale.id, userId: me.id, note: `${sale.number} anulada` } });
      }
      return sale.number;
    }, { timeout: 20000 });
    kickOutbox();
    return { ok: true, number };
  } catch (e) {
    if (e instanceof VoidError) return { ok: false, error: e.message };
    console.error("voidSale", e);
    return { ok: false, error: "No se pudo anular. Probá de nuevo." };
  }
}
