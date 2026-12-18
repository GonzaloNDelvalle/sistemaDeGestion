"use server";
import { updateTag } from "next/cache";
import { after } from "next/server";
import { dispatchPending, kickOutbox } from "@/modules/conector/outbox";
import { publishCatalog, queueProductsUpsert } from "@/modules/conector/publish";
import { checkCategoryPlacement, type CategoryRow } from "@/lib/categories";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { SETTINGS_TAG } from "@/lib/settings";
import { normalizeKey, skuCodeFrom } from "@/lib/text";
import { categorySchema, colorSchema, generalSchema, sizeSchema, userSchema } from "./schemas";

export type Result = { ok: true } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });
const firstError = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? "Datos inválidos";

// Toda acción vuelve a verificar el rol en el servidor: esconder el botón no alcanza.

export async function saveGeneral(input: unknown): Promise<Result> {
  await requireRole("OWNER");
  const p = generalSchema.safeParse(input);
  if (!p.success) return fail(firstError(p.error));
  const d = p.data;
  const before = await db.settings.findUniqueOrThrow({ where: { id: "main" }, select: { listSurchargePercent: true } });
  await db.settings.update({
    where: { id: "main" },
    data: { brandName: d.brandName, primaryColor: d.primaryColor, accentColor: d.accentColor, listSurchargePercent: d.listSurchargePercent, lowMarginPercent: d.lowMarginPercent, sellerMaxDiscount: d.sellerMaxDiscount, sellerCanRefund: d.sellerCanRefund, defaultMinStock: d.defaultMinStock, skuPrefix: d.skuPrefix || null },
  });
  updateTag(SETTINGS_TAG);
  // El recargo de lista cambió: los precios de lista de la web se recalculan
  if (Number(before.listSurchargePercent) !== d.listSurchargePercent) after(async () => { try { await publishCatalog(); await dispatchPending(100); } catch (e) { console.error("republicar precios", e); } });
  return { ok: true };
}

async function categoryRows(): Promise<CategoryRow[]> {
  const rows = await db.category.findMany({ select: { id: true, name: true, parentId: true, _count: { select: { products: true } } } });
  return rows.map((r) => ({ id: r.id, name: r.name, parentId: r.parentId, products: r._count.products }));
}

/** Alta, cambio de nombre o cambio de principal. Un solo nivel de subcategorías, igual que la web. */
export async function saveCategory(input: unknown): Promise<Result> {
  await requireRole("OWNER");
  const p = categorySchema.safeParse(input);
  if (!p.success) return fail(firstError(p.error));
  const d = p.data;
  const rows = await categoryRows();
  const current = d.id ? rows.find((r) => r.id === d.id) : null;
  if (d.id && !current) return fail("La categoría no existe");
  const problem = checkCategoryPlacement(rows, d);
  if (problem) return fail(problem);
  if (!current) {
    await db.category.create({ data: { name: d.name, parentId: d.parentId, skuCode: skuCodeFrom(d.name, 3) } });
    return { ok: true };
  }
  if (current.name === d.name && current.parentId === d.parentId) return { ok: true };
  // El código de SKU no cambia: los SKU son fijos. La web vincula la categoría por nombre, así que se le reenvían
  // los productos de esta categoría (y de sus subcategorías, porque cambió el nombre de su principal).
  const queued = await db.$transaction(async (tx) => {
    await tx.category.update({ where: { id: current.id }, data: { name: d.name, parentId: d.parentId } });
    const products = await tx.product.findMany({ where: { OR: [{ categoryId: current.id }, { category: { parentId: current.id } }] }, select: { id: true } });
    return queueProductsUpsert(tx, products.map((pr) => pr.id));
  }, { timeout: 20_000 });
  if (queued.queued) kickOutbox();
  return { ok: true };
}
export async function deleteCategory(id: string): Promise<Result> {
  await requireRole("OWNER");
  if (await db.category.count({ where: { parentId: id } })) return fail("Tiene subcategorías: quitalas o movelas primero");
  if (await db.product.count({ where: { categoryId: id } })) return fail("Hay productos en esta categoría");
  const r = await db.category.deleteMany({ where: { id } });
  return r.count ? { ok: true } : fail("La categoría no existe");
}

export async function addSize(input: unknown): Promise<Result> {
  await requireRole("OWNER");
  const p = sizeSchema.safeParse(input);
  if (!p.success) return fail(firstError(p.error));
  const all = await db.size.findMany({ select: { name: true, sortOrder: true } });
  if (all.some((s) => normalizeKey(s.name) === normalizeKey(p.data))) return fail("Ese talle ya existe");
  await db.size.create({ data: { name: p.data, skuCode: skuCodeFrom(p.data, 3), sortOrder: Math.max(-1, ...all.map((s) => s.sortOrder)) + 1 } });
  return { ok: true };
}
export async function deleteSize(id: string): Promise<Result> {
  await requireRole("OWNER");
  if (await db.variant.count({ where: { sizeId: id } })) return fail("Hay productos con este talle");
  await db.size.deleteMany({ where: { id } });
  return { ok: true };
}

export async function addColor(input: unknown): Promise<Result> {
  await requireRole("OWNER");
  const p = colorSchema.safeParse(input);
  if (!p.success) return fail(firstError(p.error));
  const nameKey = normalizeKey(p.data.name);
  if (await db.color.findUnique({ where: { nameKey } })) return fail("Ese color ya existe");
  await db.color.create({ data: { name: p.data.name, nameKey, skuCode: skuCodeFrom(p.data.name, 3), hexCode: p.data.hex } });
  return { ok: true };
}
export async function deleteColor(id: string): Promise<Result> {
  await requireRole("OWNER");
  if (await db.variant.count({ where: { colorId: id } })) return fail("Hay productos con este color");
  await db.color.deleteMany({ where: { id } });
  return { ok: true };
}

export async function createUser(input: unknown): Promise<Result> {
  await requireRole("OWNER");
  const p = userSchema.safeParse(input);
  if (!p.success) return fail(firstError(p.error));
  const d = p.data;
  if (await db.user.findUnique({ where: { email: d.email } })) return fail("Ya hay un usuario con ese email");
  const id = randomUUID();
  await db.user.create({
    data: { id, name: d.name, email: d.email, emailVerified: true, role: d.role, accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(d.password) } } },
  });
  return { ok: true };
}

export async function setUserActive(id: string, active: boolean): Promise<Result> {
  const me = await requireRole("OWNER");
  if (id === me.id) return fail("No podés desactivarte a vos misma");
  await db.user.update({ where: { id }, data: { isActive: active } });
  if (!active) await db.session.deleteMany({ where: { userId: id } }); // cierra sus sesiones abiertas
  return { ok: true };
}

export async function resetUserPassword(id: string, password: string): Promise<Result> {
  await requireRole("OWNER");
  const p = userSchema.shape.password.safeParse(password);
  if (!p.success) return fail(firstError(p.error));
  const acc = await db.account.findFirst({ where: { userId: id, providerId: "credential" }, select: { id: true } });
  if (!acc) return fail("Ese usuario no tiene cuenta con clave");
  await db.account.update({ where: { id: acc.id }, data: { password: await hashPassword(p.data) } });
  await db.session.deleteMany({ where: { userId: id } }); // tiene que entrar de nuevo con la clave nueva
  return { ok: true };
}

export async function setUserRole(id: string, role: string): Promise<Result> {
  const me = await requireRole("OWNER");
  if (id === me.id) return fail("No podés cambiar tu propio rol");
  if (role !== "OWNER" && role !== "SELLER") return fail("Rol inválido");
  await db.user.update({ where: { id }, data: { role } });
  return { ok: true };
}

/** Comisión que se descuenta de cada cobro con un medio de pago (la dueña la carga según lo que le cobra cada medio). */
export async function setPaymentFee(id: string, fee: number): Promise<Result> {
  await requireRole("OWNER");
  if (!Number.isFinite(fee) || fee < 0 || fee > 50) return fail("La comisión tiene que estar entre 0 y 50 %.");
  const r = await db.paymentMethod.updateMany({ where: { id, isSystem: false, isStoreCredit: false }, data: { feePercent: Math.round(fee * 100) / 100 } });
  return r.count ? { ok: true } : fail("El medio de pago no existe.");
}
