import "server-only";
import { db } from "@/lib/db";
import type { Role } from "@/lib/session";

export type ReturnRow = {
  id: string; number: string; at: string; kind: "REFUND" | "CREDIT" | "EXCHANGE"; status: "PENDING_RECEIPT" | "RECEIVED" | "CANCELLED";
  sale: string; customer: string | null; reason: string; amount: number; refundAmount: number; creditAmount: number; refundVia: string | null;
  exchangeSale: string | null; exchangeLines: { text: string; amount: number }[]; receivedAt: string | null;
  lines: { id: string; text: string; sub: string; hex: string | null; qty: number; amount: number; condition: "OK" | "DAMAGED" | null }[];
};

/** Listado de devoluciones y cambios. El dinero devuelto solo se resume para la dueña (se calcula en la pantalla). */
export async function getReturns(_role: Role): Promise<ReturnRow[]> {
  const rows = await db.return.findMany({
    orderBy: { createdAt: "desc" }, take: 300,
    include: {
      sale: { select: { number: true } }, customer: { select: { name: true } },
      exchangeSale: { select: { number: true, lines: { include: { variant: { include: { product: true, size: true } } } } } },
      lines: { include: { variant: { include: { product: true, size: true, color: true } } } },
    },
  });
  return rows.map((r) => ({
    id: r.id, number: r.number, at: r.createdAt.toISOString(), kind: r.kind, status: r.status,
    sale: r.sale.number, customer: r.customer?.name ?? null, reason: r.reason,
    amount: Number(r.amount), refundAmount: Number(r.refundAmount), creditAmount: Number(r.creditAmount), refundVia: r.refundVia,
    exchangeSale: r.exchangeSale?.number ?? null,
    exchangeLines: r.exchangeSale?.lines.map((l) => ({ text: `${l.quantity}× ${l.variant.product.name} · ${l.variant.size.name}`, amount: Number(l.lineTotal) })) ?? [],
    receivedAt: r.receivedAt?.toISOString() ?? null,
    lines: r.lines.map((l) => ({ id: l.id, text: `${l.quantity}× ${l.variant.product.name}`, sub: `${l.variant.size.name}${l.variant.color ? " · " + l.variant.color.name : ""}`, hex: l.variant.color?.hexCode ?? null, qty: l.quantity, amount: Number(l.amount), condition: l.condition })),
  }));
}
