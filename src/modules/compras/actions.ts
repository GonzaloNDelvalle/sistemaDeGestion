"use server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { kickOutbox, queueStockAdjust } from "@/modules/conector/outbox";
import { avgAfterCancel, avgAfterPurchase, landedCosts } from "./cost";

export type Result = { ok: true } | { ok: false; error: string };
class PurchaseError extends Error {}

const money = z.number({ error: "Poné un número" }).min(0, "No puede ser negativo").max(100_000_000);
const purchaseSchema = z.object({
  requestId: z.string().min(8).max(80),
  supplierId: z.string().nullable(),
  /** AAAA-MM-DD */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Poné la fecha"),
  extraCosts: money,
  notes: z.string().trim().max(300).nullable(),
  lines: z.array(z.object({ variantId: z.string().min(1), quantity: z.number().int("Cantidad entera").min(1, "La cantidad es al menos 1").max(100000), unitCost: money.refine((n) => n > 0, "El costo tiene que ser mayor a 0") })).min(1, "Agregá al menos un producto").max(200),
});

const lock = (tx: Prisma.TransactionClient, id: string) => tx.$queryRaw`SELECT "id" FROM "Variant" WHERE "id" = ${id} FOR UPDATE`;

/** Registra una compra: suma el stock, actualiza el costo promedio y el de reposición, y avisa a la web. Todo en una transacción. */
export async function registerPurchase(input: unknown): Promise<Result> {
  const me = await requireRole("OWNER");
  const p = purchaseSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  const d = p.data;
  if (new Set(d.lines.map((l) => l.variantId)).size !== d.lines.length) return { ok: false, error: "Hay un producto repetido: sumá las cantidades en una sola línea." };
  if (await db.purchase.findUnique({ where: { requestId: d.requestId }, select: { id: true } })) return { ok: true };
  try {
    await db.$transaction(async (tx) => {
      const landed = landedCosts(d.lines, d.extraCosts);
      const total = d.lines.reduce((a, l) => a + l.quantity * l.unitCost, 0) + d.extraCosts;
      const purchase = await tx.purchase.create({ data: { requestId: d.requestId, supplierId: d.supplierId, date: new Date(`${d.date}T15:00:00.000Z`), extraCosts: d.extraCosts, total, notes: d.notes, userId: me.id } });
      const adjust: { variantId: string; delta: number }[] = [];
      for (const [i, l] of d.lines.entries()) {
        await lock(tx, l.variantId);
        const v = await tx.variant.findUnique({ where: { id: l.variantId }, select: { stock: true, avgCost: true, replacementCost: true } });
        if (!v) throw new PurchaseError("Un producto de la compra ya no existe.");
        const avg = avgAfterPurchase(v.stock, v.avgCost ? Number(v.avgCost) : null, l.quantity, landed[i]);
        await tx.purchaseLine.create({ data: { purchaseId: purchase.id, variantId: l.variantId, quantity: l.quantity, unitCost: l.unitCost, landedUnitCost: landed[i], prevAvgCost: v.avgCost, prevReplacement: v.replacementCost } });
        const after = v.stock + l.quantity;
        await tx.variant.update({ where: { id: l.variantId }, data: { stock: after, avgCost: avg, replacementCost: landed[i] } });
        await tx.stockMovement.create({ data: { variantId: l.variantId, delta: l.quantity, type: "PURCHASE", stockAfter: after, unitCost: landed[i], refType: "PURCHASE", refId: purchase.id, userId: me.id, note: "Compra" } });
        adjust.push({ variantId: l.variantId, delta: l.quantity });
      }
      await queueStockAdjust(tx, { type: "PURCHASE", id: purchase.id }, adjust);
    });
  } catch (e) {
    if (e instanceof PurchaseError) return { ok: false, error: e.message };
    throw e;
  }
  kickOutbox();
  return { ok: true };
}

/** Anula una compra: saca el stock que había sumado (si ya se vendió, no se puede) y vuelve atrás el costo promedio. */
export async function cancelPurchase(id: string, reason: string): Promise<Result> {
  const me = await requireRole("OWNER");
  const why = String(reason ?? "").trim();
  if (!why) return { ok: false, error: "Poné el motivo de la anulación." };
  try {
    await db.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUnique({ where: { id }, include: { lines: true } });
      if (!purchase) throw new PurchaseError("La compra no existe.");
      if (purchase.status === "CANCELLED") throw new PurchaseError("La compra ya estaba anulada.");
      const adjust: { variantId: string; delta: number }[] = [];
      for (const l of purchase.lines) {
        await lock(tx, l.variantId);
        const v = await tx.variant.findUniqueOrThrow({ where: { id: l.variantId }, select: { stock: true, avgCost: true, replacementCost: true } });
        if (v.stock < l.quantity) throw new PurchaseError("No se puede anular: parte de esa mercadería ya se vendió. Ajustá el stock a mano si hace falta.");
        const avg = avgAfterCancel(v.stock, v.avgCost ? Number(v.avgCost) : null, l.quantity, Number(l.landedUnitCost), l.prevAvgCost ? Number(l.prevAvgCost) : null);
        // costo de reposición: el de la compra anterior que quede, o el que había antes de esta
        const prev = await tx.purchaseLine.findFirst({ where: { variantId: l.variantId, purchaseId: { not: purchase.id }, purchase: { status: "RECEIVED" } }, orderBy: { purchase: { date: "desc" } }, select: { landedUnitCost: true } });
        const after = v.stock - l.quantity;
        await tx.variant.update({ where: { id: l.variantId }, data: { stock: after, avgCost: avg, replacementCost: prev?.landedUnitCost ?? l.prevReplacement } });
        await tx.stockMovement.create({ data: { variantId: l.variantId, delta: -l.quantity, type: "ADJUSTMENT", stockAfter: after, refType: "PURCHASE", refId: purchase.id, userId: me.id, note: `Compra anulada: ${why}` } });
        adjust.push({ variantId: l.variantId, delta: -l.quantity });
      }
      await tx.purchase.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: why } });
      await queueStockAdjust(tx, { type: "ADJUSTMENT", id: `void-${purchase.id}` }, adjust);
    });
  } catch (e) {
    if (e instanceof PurchaseError) return { ok: false, error: e.message };
    throw e;
  }
  kickOutbox();
  return { ok: true };
}

export async function createSupplier(name: string): Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }> {
  await requireRole("OWNER");
  const n = String(name ?? "").trim();
  if (!n) return { ok: false, error: "Poné el nombre del proveedor." };
  if (n.length > 80) return { ok: false, error: "El nombre es muy largo." };
  const dup = await db.supplier.findFirst({ where: { name: { equals: n, mode: "insensitive" } } });
  if (dup) return { ok: false, error: "Ese proveedor ya existe." };
  const s = await db.supplier.create({ data: { name: n } });
  return { ok: true, id: s.id, name: s.name };
}

const costSchema = z.object({ variantId: z.string().min(1), cost: money.refine((n) => n > 0, "El costo tiene que ser mayor a 0"), wholeProduct: z.boolean() });

/** Carga el costo a mano (para el stock que ya existía sin costo). Fija el promedio y el de reposición; no cambia ventas anteriores. */
export async function setCost(input: unknown): Promise<Result> {
  await requireRole("OWNER");
  const p = costSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  const v = await db.variant.findUnique({ where: { id: p.data.variantId }, select: { productId: true } });
  if (!v) return { ok: false, error: "La variante no existe." };
  await db.variant.updateMany({ where: p.data.wholeProduct ? { productId: v.productId } : { id: p.data.variantId }, data: { avgCost: p.data.cost, replacementCost: p.data.cost } });
  return { ok: true };
}
