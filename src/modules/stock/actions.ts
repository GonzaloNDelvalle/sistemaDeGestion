"use server";
import { kickOutbox, queueStockAdjust } from "@/modules/conector/outbox";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole, requireUser } from "@/lib/session";
import { getHistory } from "./queries";

export type Result = { ok: true; stock: number } | { ok: false; error: string };

const adjustSchema = z.object({
  variantId: z.string().min(1),
  kind: z.enum(["COUNT", "IN", "SHRINKAGE"]),
  qty: z.number({ error: "Poné una cantidad" }).int("Tiene que ser un número entero").min(-100000).max(100000),
  reason: z.string().trim().min(1, "Poné un motivo").max(200),
  minStock: z.number().int().min(0).max(100000).nullable(),
});

/** Ajusta el stock de una variante y deja el movimiento en el historial, todo en la misma transacción. */
export async function adjustStock(input: unknown): Promise<Result> {
  const me = await requireRole("OWNER");
  const p = adjustSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  const { variantId, kind, qty, reason, minStock } = p.data;
  const delta = kind === "COUNT" ? qty : kind === "IN" ? Math.abs(qty) : -Math.abs(qty);

  const result = await db.$transaction(async (tx) => {
    const v = await tx.variant.findUnique({ where: { id: variantId }, select: { stock: true } });
    if (!v) return { ok: false as const, error: "La variante no existe" };
    if (minStock !== null) await tx.variant.update({ where: { id: variantId }, data: { minStock } });
    if (delta === 0) return { ok: true as const, stock: v.stock };
    // El WHERE evita que dos ajustes a la vez dejen el stock negativo
    const upd = await tx.variant.updateMany({ where: { id: variantId, stock: { gte: -delta } }, data: { stock: { increment: delta } } });
    if (upd.count === 0) return { ok: false as const, error: "El stock no puede quedar negativo" };
    const after = (await tx.variant.findUniqueOrThrow({ where: { id: variantId }, select: { stock: true } })).stock;
    await tx.stockMovement.create({ data: { variantId, delta, type: kind === "SHRINKAGE" ? "SHRINKAGE" : "ADJUSTMENT", stockAfter: after, userId: me.id, note: reason } });
    await queueStockAdjust(tx, { type: kind === "SHRINKAGE" ? "SHRINKAGE" : kind === "IN" ? "PURCHASE" : "ADJUSTMENT", id: `mov-${variantId}-${Date.now()}` }, [{ variantId, delta }]);
    return { ok: true as const, stock: after };
  });
  if (result.ok) kickOutbox();
  return result;
}

export async function loadHistory(variantId: string) {
  await requireUser();
  return getHistory(variantId);
}
