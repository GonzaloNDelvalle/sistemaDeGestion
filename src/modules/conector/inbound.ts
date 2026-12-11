import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { Tx } from "./outbox";

/** Lo que la web nos cuenta (contrato, sección 4). Cada handler es idempotente: repetirlo no duplica nada. */
export type Outcome = { status: number; body: unknown; review?: boolean };

const num = z.union([z.string(), z.number()]).transform((v) => Number(v)).pipe(z.number().finite());
const orderSchema = z.object({
  id: z.string().min(1).max(100),
  number: z.union([z.string(), z.number()]).transform(String),
  paidAt: z.string().optional(),
  subtotal: num, discountAmount: num.default(0), couponCode: z.string().nullable().optional(), couponDiscount: num.default(0),
  shippingCost: num.default(0), totalAmount: num,
  payment: z.object({ provider: z.string().min(1).max(40), method: z.string().max(60).nullable().optional(), installments: z.number().int().nullable().optional() }),
  deliveryType: z.string().nullable().optional(),
  lines: z.array(z.object({ sku: z.string().min(1).max(80), quantity: z.number().int().min(1).max(10000), unitPrice: num, subtotal: num })).min(1).max(200),
});
const refundSchema = z.object({
  order: z.object({ id: z.string().min(1).max(100), number: z.union([z.string(), z.number()]).transform(String).optional() }),
  refund: z.object({ amount: num, reason: z.enum(["REFUND", "CHARGEBACK"]).default("REFUND"), lines: z.array(z.object({ sku: z.string().min(1), quantity: z.number().int().min(1) })).optional() }),
});
export type OrderPaid = z.infer<typeof orderSchema>;

const err = (status: number, code: string, message: string, details?: unknown): Outcome => ({ status, body: { error: { code, message, ...(details ? { details } : {}) } } });
const r2 = (n: number) => Math.round(n * 100) / 100;

export const webMethodKey = (p: { provider: string; method?: string | null }) => `${p.provider.toUpperCase()}:${(p.method ?? "").toLowerCase()}`;

/** `order.paid`: crea la venta del canal Web y descuenta el stock del sistema (la web ya descontó el suyo). */
export async function handleOrderPaid(tx: Tx, raw: unknown): Promise<Outcome> {
  const parsed = z.object({ order: orderSchema }).safeParse(raw);
  if (!parsed.success) return err(400, "INVALID_PAYLOAD", parsed.error.issues[0]?.message ?? "Datos inválidos");
  const o = parsed.data.order;

  const existing = await tx.sale.findUnique({ where: { externalOrderId: o.id }, select: { id: true, number: true } });
  if (existing) return { status: 200, body: { saleId: existing.id, number: existing.number, duplicate: true } };

  const [channel, owner] = await Promise.all([
    tx.salesChannel.findFirst({ where: { kind: "WEB", isActive: true } }),
    tx.user.findFirst({ where: { role: "OWNER", isActive: true }, orderBy: { createdAt: "asc" } }),
  ]);
  if (!channel || !owner) return err(500, "INTERNAL", "Falta el canal Web o la dueña en el sistema.");

  const skus = [...new Set(o.lines.map((l) => l.sku.toUpperCase()))];
  const variants = await tx.variant.findMany({ where: { sku: { in: skus } }, include: { product: true } });
  const bySku = new Map(variants.map((v) => [v.sku.toUpperCase(), v]));
  const known = o.lines.filter((l) => bySku.has(l.sku.toUpperCase()));
  const unknown = o.lines.filter((l) => !bySku.has(l.sku.toUpperCase())).map((l) => l.sku);
  if (!known.length) return err(404, "UNKNOWN_SKU", "Ninguno de los SKU existe en el sistema.", unknown.map((sku) => ({ sku })));

  const notes: string[] = [];
  if (unknown.length) notes.push(`SKU desconocidos (no se cargaron): ${unknown.join(", ")}.`);

  // Medio de pago: tabla de equivalencias; si falta, se usa uno de lista y se marca para revisar
  const key = webMethodKey(o.payment);
  const map = await tx.webPaymentMap.findUnique({ where: { externalKey: key }, include: { method: true } });
  let method = map?.method ?? null;
  if (!method) {
    method = await tx.paymentMethod.findFirst({ where: { isActive: true, isSystem: false, isStoreCredit: false, priceType: "LIST" }, orderBy: { sortOrder: "asc" } })
      ?? await tx.paymentMethod.findFirst({ where: { isActive: true, isSystem: false, isStoreCredit: false }, orderBy: { sortOrder: "asc" } });
    notes.push(`Medio de pago sin equivalencia (${key}): se registró como ${method?.name ?? "—"}. Cargá la equivalencia en Ajustes › Conexión web.`);
  }
  if (!method) return err(500, "INTERNAL", "No hay medios de pago en el sistema.");

  // Lo cobrado por la mercadería (sin envío): se reparte entre las líneas en proporción a su subtotal
  const goods = Math.max(0, o.subtotal - o.discountAmount - o.couponDiscount);
  const ratio = o.subtotal > 0 ? goods / o.subtotal : 1;
  const lineTotals = known.map((l) => r2(l.subtotal * ratio));
  const total = r2(lineTotals.reduce((a, b) => a + b, 0));
  const fee = r2((total * Number(method.feePercent)) / 100);

  const ch = await tx.salesChannel.update({ where: { id: channel.id }, data: { nextNumber: { increment: 1 } } });
  const number = `${ch.numberPrefix}-${String(ch.nextNumber - 1).padStart(4, "0")}`;
  const paidAt = o.paidAt ? new Date(o.paidAt) : new Date();
  const sale = await tx.sale.create({
    data: {
      requestId: `web-${o.id}`, externalOrderId: o.id, channelId: channel.id, number, sellerId: owner.id,
      subtotal: r2(known.reduce((a, l) => a + l.subtotal, 0)), discountAmount: r2(o.discountAmount + o.couponDiscount), discountReason: o.couponCode ? `Cupón ${o.couponCode}` : null,
      total, feesTotal: fee, syncStatus: "SYNCED", createdAt: Number.isNaN(paidAt.getTime()) ? new Date() : paidAt,
      notes: `Orden web #${o.number}${o.shippingCost > 0 ? ` · envío $ ${o.shippingCost} (no incluido)` : ""}`,
      lines: { create: known.map((l, i) => { const v = bySku.get(l.sku.toUpperCase())!; return { variantId: v.id, quantity: l.quantity, unitPrice: l.unitPrice, noSurcharge: v.product.noSurcharge, unitCost: v.avgCost, lineTotal: lineTotals[i] }; }) },
      payments: { create: [{ methodId: method.id, part: total, amount: total, feeAmount: fee }] },
    },
  });

  // Stock del sistema: baja lo vendido; si no alcanza (diferencia con la web) queda en 0 y se avisa
  for (const l of known) {
    const v = bySku.get(l.sku.toUpperCase())!;
    const cur = await tx.variant.findUniqueOrThrow({ where: { id: v.id }, select: { stock: true } });
    const take = Math.min(cur.stock, l.quantity);
    if (take < l.quantity) notes.push(`Stock del sistema menor al vendido en la web (${v.sku}: había ${cur.stock}, se vendieron ${l.quantity}).`);
    if (take > 0) {
      const after = (await tx.variant.update({ where: { id: v.id }, data: { stock: { decrement: take } }, select: { stock: true } })).stock;
      await tx.stockMovement.create({ data: { variantId: v.id, delta: -take, type: "SALE", stockAfter: after, unitCost: v.avgCost, refType: "Sale", refId: sale.id, userId: owner.id, note: `${number} (web #${o.number})` } });
    }
  }
  if (notes.length) await tx.sale.update({ where: { id: sale.id }, data: { needsReview: true, reviewNote: notes.join(" ") } });
  return { status: 200, body: { saleId: sale.id, number }, review: notes.length > 0 };
}

/** `order.refunded`: crea una devolución pendiente de recibir; el stock vuelve cuando se registra la recepción. */
export async function handleOrderRefunded(tx: Tx, raw: unknown, eventId: string): Promise<Outcome> {
  const parsed = refundSchema.safeParse(raw);
  if (!parsed.success) return err(400, "INVALID_PAYLOAD", parsed.error.issues[0]?.message ?? "Datos inválidos");
  const { order, refund } = parsed.data;
  const sale = await tx.sale.findUnique({ where: { externalOrderId: order.id }, include: { lines: { include: { variant: true } } } });
  if (!sale) return err(404, "UNKNOWN_SKU", `No hay ninguna venta del sistema para la orden ${order.id}.`);
  const requestId = `web-refund-${eventId}`;
  const dup = await tx.return.findUnique({ where: { requestId }, select: { id: true, number: true } });
  if (dup) return { status: 200, body: { returnId: dup.id, number: dup.number, duplicate: true } };
  const owner = await tx.user.findFirst({ where: { role: "OWNER", isActive: true }, orderBy: { createdAt: "asc" } });
  if (!owner) return err(500, "INTERNAL", "No hay dueña activa.");

  const notes: string[] = [];
  const prior = await tx.returnLine.groupBy({ by: ["saleLineId"], where: { return: { saleId: sale.id, status: { not: "CANCELLED" } } }, _sum: { quantity: true } });
  const done = new Map(prior.map((p) => [p.saleLineId, p._sum.quantity ?? 0]));
  const lines: { saleLineId: string; variantId: string; quantity: number; amount: number }[] = [];
  const wanted = refund.lines ?? [];
  for (const w of wanted) {
    const sl = sale.lines.find((x) => x.variant.sku.toUpperCase() === w.sku.toUpperCase());
    if (!sl) { notes.push(`El SKU ${w.sku} no está en la venta ${sale.number}.`); continue; }
    const left = sl.quantity - (done.get(sl.id) ?? 0);
    const q = Math.min(w.quantity, left);
    if (q < w.quantity) notes.push(`${w.sku}: se pidió devolver ${w.quantity} y solo quedaban ${Math.max(left, 0)}.`);
    if (q > 0) { lines.push({ saleLineId: sl.id, variantId: sl.variantId, quantity: q, amount: r2((Number(sl.lineTotal) / sl.quantity) * q) }); done.set(sl.id, (done.get(sl.id) ?? 0) + q); }
  }
  const c = await tx.counter.upsert({ where: { key: "return-R" }, create: { key: "return-R", next: 2 }, update: { next: { increment: 1 } } });
  const number = `R-${String(c.next - 1).padStart(4, "0")}`;
  const nothingToReceive = lines.length === 0;
  const ret = await tx.return.create({
    data: {
      requestId, number, saleId: sale.id, kind: "REFUND", amount: refund.amount, refundAmount: refund.amount, creditAmount: 0, refundVia: "Web",
      status: nothingToReceive ? "RECEIVED" : "PENDING_RECEIPT", receivedAt: nothingToReceive ? new Date() : null, receivedById: nothingToReceive ? owner.id : null,
      customerId: sale.customerId, reason: refund.reason === "CHARGEBACK" ? "Contracargo (web)" : "Reintegro desde la web", userId: owner.id,
      lines: { create: lines },
    },
  });
  if (notes.length) await tx.sale.update({ where: { id: sale.id }, data: { needsReview: true, reviewNote: [sale.reviewNote, ...notes].filter(Boolean).join(" ") } });
  return { status: 200, body: { returnId: ret.id, number }, review: notes.length > 0 || refund.reason === "CHARGEBACK" };
}

/** `order.paid_without_stock`: no crea venta; queda para que la dueña lo resuelva (reintegrar o conseguir la prenda). */
export function handlePaidWithoutStock(raw: unknown): Outcome {
  const parsed = z.object({ order: orderSchema }).safeParse(raw);
  if (!parsed.success) return err(400, "INVALID_PAYLOAD", parsed.error.issues[0]?.message ?? "Datos inválidos");
  return { status: 200, body: { accepted: true }, review: true };
}

export async function processInbound(type: string, payload: unknown, eventId: string): Promise<Outcome> {
  if (type === "order.paid") return db.$transaction((tx) => handleOrderPaid(tx, payload), { timeout: 20000 });
  if (type === "order.refunded") return db.$transaction((tx) => handleOrderRefunded(tx, payload, eventId), { timeout: 20000 });
  if (type === "order.paid_without_stock") return handlePaidWithoutStock(payload);
  return err(400, "INVALID_PAYLOAD", `Tipo de evento desconocido: ${type}`);
}

export type { Prisma };
