"use server";
import ExcelJS from "exceljs";
import { updateTag } from "next/cache";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { normalizeKey, skuCodeFrom } from "@/lib/text";
import { parseWorkbook, type ImportPlan } from "./parse";
import { guessHex } from "./colors";

const MAX_BYTES = 5 * 1024 * 1024;
export type PreviewResult =
  | { ok: true; plan: ImportPlan; hexes: Record<string, string>; existing: { skus: number; colors: number } }
  | { ok: false; error: string };
export type ImportResult = { ok: true; created: { products: number; variants: number; units: number; skipped: number } } | { ok: false; error: string };

async function load(form: FormData, skuPrefix: string): Promise<{ plan: ImportPlan } | { error: string }> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Elegí un archivo .xlsx" };
  if (!file.name.toLowerCase().endsWith(".xlsx")) return { error: "El archivo tiene que ser .xlsx (Excel). Si es de Google Sheets, usá Archivo > Descargar > Excel." };
  if (file.size > MAX_BYTES) return { error: "El archivo es demasiado grande (máximo 5 MB)." };
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    return { plan: parseWorkbook(wb, skuPrefix) };
  } catch {
    return { error: "No se pudo leer el archivo. ¿Es un Excel válido?" };
  }
}

/** Paso 1: lee la planilla y muestra qué haría. No escribe nada. */
export async function previewImport(form: FormData): Promise<PreviewResult> {
  await requireRole("OWNER");
  const settings = await db.settings.findUniqueOrThrow({ where: { id: "main" } });
  const r = await load(form, settings.skuPrefix ?? "");
  if ("error" in r) return { ok: false, error: r.error };
  const { plan } = r;
  const [skus, colors] = await Promise.all([
    db.variant.findMany({ where: { sku: { in: plan.products.flatMap((p) => p.variants.map((v) => v.sku)) } }, select: { sku: true } }),
    db.color.findMany({ select: { nameKey: true, hexCode: true } }),
  ]);
  const have = new Map(colors.map((c) => [c.nameKey, c.hexCode]));
  const hexes = Object.fromEntries(plan.colors.map((c) => [c.key, have.get(c.key) ?? guessHex(c.name)]));
  return { ok: true, plan, hexes, existing: { skus: skus.length, colors: plan.colors.filter((c) => have.has(c.key)).length } };
}

const hexMap = z.record(z.string(), z.string().regex(/^#[0-9a-fA-F]{6}$/));

/** Paso 2: vuelve a leer el archivo en el servidor (no confía en lo que mostró el navegador) y lo guarda. */
export async function confirmImport(form: FormData): Promise<ImportResult> {
  await requireRole("OWNER");
  const settings = await db.settings.findUniqueOrThrow({ where: { id: "main" } });
  const r = await load(form, settings.skuPrefix ?? "");
  if ("error" in r) return { ok: false, error: r.error };
  const { plan } = r;
  if (plan.errors.length) return { ok: false, error: "La planilla tiene errores: corregilos y volvé a subirla." };
  let hexes: Record<string, string>;
  try { hexes = hexMap.parse(JSON.parse(String(form.get("hexes") ?? "{}"))); } catch { return { ok: false, error: "Colores inválidos" }; }

  const created = await db.$transaction(async (tx) => {
    // Categorías (primero las raíz, luego las hijas)
    const catId = new Map<string, string>(); // clave "padre|nombre"
    for (const c of [...plan.categories].sort((a, b) => Number(!!a.parent) - Number(!!b.parent))) {
      const parentId = c.parent ? catId.get(`|${normalizeKey(c.parent)}`) ?? null : null;
      const found = await tx.category.findFirst({ where: { parentId, name: { equals: c.name, mode: "insensitive" } } });
      const row = found ?? (await tx.category.create({ data: { name: c.name, skuCode: c.code, parentId } }));
      catId.set(`${c.parent ? normalizeKey(c.parent) : ""}|${normalizeKey(c.name)}`, row.id);
    }
    // Talles
    const sizeId = new Map<string, string>();
    const existingSizes = await tx.size.findMany();
    let order = Math.max(-1, ...existingSizes.map((s) => s.sortOrder)) + 1;
    for (const name of plan.sizes) {
      const found = existingSizes.find((s) => normalizeKey(s.name) === normalizeKey(name));
      const row = found ?? (await tx.size.create({ data: { name, skuCode: normalizeKey(name) === "unico" ? "U" : skuCodeFrom(name, 3), sortOrder: order++ } }));
      sizeId.set(normalizeKey(name), row.id);
    }
    // Colores
    const colorId = new Map<string, string>();
    for (const c of plan.colors) {
      const found = await tx.color.findUnique({ where: { nameKey: c.key } });
      const row = found ?? (await tx.color.create({ data: { name: c.name, nameKey: c.key, skuCode: skuCodeFrom(c.name, 3), hexCode: hexes[c.key] ?? "#cccccc" } }));
      colorId.set(c.key, row.id);
    }
    // Productos y variantes en pocas consultas (ids propios + inserciones masivas).
    // Los SKU que ya existen se saltean: se puede volver a importar sin duplicar.
    const have = new Set((await tx.variant.findMany({ select: { sku: true } })).map((v) => v.sku));
    const prodRows: Prisma.ProductCreateManyInput[] = [], varRows: Prisma.VariantCreateManyInput[] = [], movRows: Prisma.StockMovementCreateManyInput[] = [];
    let units = 0, skipped = 0;
    for (const p of plan.products) {
      const fresh = p.variants.filter((v) => !have.has(v.sku));
      skipped += p.variants.length - fresh.length;
      if (!fresh.length) continue;
      const categoryId = catId.get(`${p.parent ? normalizeKey(p.parent) : ""}|${normalizeKey(p.category)}`)!;
      const prior = await tx.product.findUnique({ where: { name_categoryId: { name: p.name, categoryId } }, select: { id: true } });
      const productId = prior?.id ?? randomUUID();
      if (!prior) prodRows.push({ id: productId, name: p.name, categoryId, cashPrice: p.cashPrice, noSurcharge: p.noSurcharge, syncToWeb: p.syncToWeb, notes: p.notes });
      for (const v of fresh) {
        const id = randomUUID();
        varRows.push({ id, productId, sku: v.sku, sizeId: sizeId.get(normalizeKey(v.size))!, colorId: v.color ? colorId.get(normalizeKey(v.color)) : null, cashPriceOverride: v.priceOverride, stock: v.stock });
        if (v.stock > 0) movRows.push({ variantId: id, delta: v.stock, type: "INITIAL", stockAfter: v.stock, note: "Importado de la planilla" });
        units += v.stock;
      }
    }
    await tx.product.createMany({ data: prodRows });
    await tx.variant.createMany({ data: varRows });
    await tx.stockMovement.createMany({ data: movRows });
    const products = prodRows.length, variants = varRows.length;
    return { products, variants, units, skipped };
  }, { timeout: 60_000, maxWait: 10_000 });

  updateTag("settings");
  return { ok: true, created };
}
