"use server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { parseNum } from "@/lib/number";
import { requireRole } from "@/lib/session";
import { kickOutbox } from "@/modules/conector/outbox";
import { queueProductUpsert } from "@/modules/conector/publish";
import { buildSku } from "./sku";

export type Result = { ok: true } | { ok: false; error: string };

const money = z.preprocess((v) => (typeof v === "string" ? parseNum(v) ?? NaN : v), z.number({ error: "Poné un número" }));
const variant = z.object({
  id: z.string().nullable(),
  sizeId: z.string().min(1, "Elegí un talle"),
  colorId: z.string().nullable(),
  priceOverride: money.pipe(z.number().positive("El precio debe ser mayor a 0")).nullable(),
  stock: z.number().int("El stock debe ser un número entero").min(0, "El stock no puede ser negativo").max(100000),
  minStock: z.number().int().min(0).max(100000).nullable(),
});
const productSchema = z.object({
  id: z.string().nullable(),
  name: z.string().trim().min(1, "Escribí el nombre").max(80, "Máximo 80 caracteres"),
  categoryId: z.string().min(1, "Elegí una categoría"),
  cashPrice: money.pipe(z.number().positive("El precio efectivo/transferencia debe ser mayor a 0").max(100_000_000)),
  discountPercentage: money.pipe(z.number().min(0).max(100)),
  noSurcharge: z.boolean(), syncToWeb: z.boolean(), archived: z.boolean(),
  notes: z.string().trim().max(500),
  variants: z.array(variant).min(1, "Agregá al menos una variante").max(60),
});

const fail = (error: string): Result => ({ ok: false, error });

export async function saveProduct(input: unknown): Promise<Result> {
  const me = await requireRole("OWNER");
  const p = productSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]?.message ?? "Datos inválidos");
  const d = p.data;
  const combo = (v: { sizeId: string; colorId: string | null }) => `${v.sizeId}|${v.colorId ?? ""}`;
  if (new Set(d.variants.map(combo)).size !== d.variants.length) return fail("Hay dos variantes con el mismo talle y color");
  // La web exige color en cada variante: sin color, rechaza el producto entero.
  if (d.syncToWeb && !d.archived && d.variants.some((v) => !v.colorId)) return fail("Para enviarlo a la web, cada variante necesita un color. Elegí el color o desmarcá \"Enviar a la web\".");

  return db.$transaction(async (tx) => {
    const [settings, category] = await Promise.all([tx.settings.findUniqueOrThrow({ where: { id: "main" } }), tx.category.findUnique({ where: { id: d.categoryId } })]);
    if (!category) return fail("La categoría no existe");
    const dup = await tx.product.findFirst({ where: { name: d.name, categoryId: d.categoryId, ...(d.id ? { id: { not: d.id } } : {}) }, select: { id: true } });
    if (dup) return fail("Ya existe un producto con ese nombre en esa categoría");

    const data = { name: d.name, categoryId: d.categoryId, cashPrice: d.cashPrice, discountPercentage: d.discountPercentage, noSurcharge: d.noSurcharge, syncToWeb: d.syncToWeb, status: d.archived ? ("ARCHIVED" as const) : ("ACTIVE" as const), notes: d.notes || null };
    let productId = d.id;
    if (productId) await tx.product.update({ where: { id: productId }, data });
    else productId = (await tx.product.create({ data })).id;

    // Variantes existentes: solo cambian precio propio y mínimo (el SKU, talle y color quedan fijos)
    for (const v of d.variants.filter((x) => x.id)) {
      await tx.variant.updateMany({ where: { id: v.id!, productId }, data: { cashPriceOverride: v.priceOverride, minStock: v.minStock } });
    }
    const fresh = d.variants.filter((x) => !x.id);
    if (fresh.length) {
      const [sizes, colors, taken] = await Promise.all([
        tx.size.findMany(), tx.color.findMany(), tx.variant.findMany({ select: { sku: true } }),
      ]);
      const used = new Set(taken.map((t) => t.sku));
      const sizeCode = new Map(sizes.map((s) => [s.id, s.skuCode])), colorName = new Map(colors.map((c) => [c.id, c.name]));
      const existing = await tx.variant.findMany({ where: { productId }, select: { sizeId: true, colorId: true } });
      for (const v of fresh) {
        if (existing.some((e) => combo(e) === combo(v))) return fail("Ya existe una variante con ese talle y color");
        if (!sizeCode.has(v.sizeId) || (v.colorId && !colorName.has(v.colorId))) return fail("Talle o color inválido");
        let sku = buildSku({ prefix: settings.skuPrefix, categoryCode: category.skuCode, productName: d.name, sizeCode: sizeCode.get(v.sizeId)!, colorName: v.colorId ? colorName.get(v.colorId)! : null });
        for (let n = 2; used.has(sku); n++) sku = sku.replace(/-\d+$/, "") + `-${n}`; // si ya existe, se agrega un número
        used.add(sku);
        const id = randomUUID();
        await tx.variant.create({ data: { id, productId, sku, sizeId: v.sizeId, colorId: v.colorId, cashPriceOverride: v.priceOverride, stock: v.stock, minStock: v.minStock } });
        if (v.stock > 0) await tx.stockMovement.create({ data: { variantId: id, delta: v.stock, type: "INITIAL", stockAfter: v.stock, userId: me.id, note: "Alta del producto" } });
      }
    }
    await queueProductUpsert(tx, productId);
    return { ok: true as const };
  }).then((r) => { if (r.ok) kickOutbox(); return r; });
}
