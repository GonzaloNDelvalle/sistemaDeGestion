"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { kickOutbox } from "@/modules/conector/outbox";
import { queueProductUpsert } from "@/modules/conector/publish";
import { variantIdsMatching } from "@/lib/search";

export type CalcVariant = { id: string; productId: string; name: string; size: string; color: string | null; sku: string; cost: number | null; costKind: "reposición" | "promedio" | null; cash: number; override: boolean; noSurcharge: boolean; discount: number };

/** Busca productos con su costo de reposición (o el promedio si no hay). Solo la dueña. */
export async function searchForCalc(q: string): Promise<CalcVariant[]> {
  await requireRole("OWNER");
  const ids = await variantIdsMatching(String(q ?? "").slice(0, 80));
  if (!ids) return [];
  const vs = await db.variant.findMany({ where: { id: { in: ids }, isActive: true, product: { status: "ACTIVE" } }, take: 25, orderBy: { product: { name: "asc" } }, include: { product: true, size: true, color: true } });
  return vs.map((v) => ({
    id: v.id, productId: v.productId, name: v.product.name, size: v.size.name, color: v.color?.name ?? null, sku: v.sku,
    cost: v.replacementCost ? Number(v.replacementCost) : v.avgCost ? Number(v.avgCost) : null, costKind: v.replacementCost ? "reposición" : v.avgCost ? "promedio" : null,
    cash: Number(v.cashPriceOverride ?? v.product.cashPrice), override: v.cashPriceOverride != null, noSurcharge: v.product.noSurcharge, discount: Number(v.product.discountPercentage),
  }));
}

const applySchema = z.object({ productId: z.string().min(1), cashPrice: z.number().positive("El precio tiene que ser mayor a 0").max(100_000_000), confirmed: z.literal(true, { error: "Falta confirmar" }) });

/** Cambia el precio efectivo/transferencia del producto (el de lista sale del recargo). Solo con confirmación explícita. */
export async function applyPrice(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireRole("OWNER");
  const p = applySchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  const found = await db.$transaction(async (tx) => {
    const r = await tx.product.updateMany({ where: { id: p.data.productId }, data: { cashPrice: p.data.cashPrice } });
    if (r.count) await queueProductUpsert(tx, p.data.productId);
    return r.count;
  });
  if (!found) return { ok: false, error: "El producto no existe." };
  kickOutbox();
  return { ok: true };
}
