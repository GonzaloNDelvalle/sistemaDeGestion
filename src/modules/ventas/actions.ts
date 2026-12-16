"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { ars } from "@/lib/money";
import { findDuplicate } from "@/modules/clientas/dedupe";
import { requireUser } from "@/lib/session";
import { findCustomers, findSaleVariants } from "./queries";
import { after } from "next/server";
import { notifyStockChange } from "@/modules/avisos/notify";
import { kickOutbox, takeOnWeb, WebConflict } from "@/modules/conector/outbox";
import { calcSale, effectiveCash, type PricedMethod } from "./pricing";

export type SaleResult = { ok: true; id: string; number: string; total: number } | { ok: false; error: string };

const saleSchema = z.object({
  requestId: z.string().min(8).max(80),
  channelId: z.string().min(1),
  customerId: z.string().nullable(),
  lines: z.array(z.object({ variantId: z.string().min(1), qty: z.number().int().min(1).max(1000) })).min(1, "Agregá al menos un producto").max(100),
  discountPercent: z.number().min(0).max(100),
  discountReason: z.string().trim().max(120).nullable(),
  notes: z.string().trim().max(300).nullable(),
  payments: z.array(z.object({ methodId: z.string().min(1), part: z.number().min(0).nullable() })).min(1, "Elegí un medio de pago").max(6),
  /** Lo que la pantalla le mostró a quien vende: si los precios cambiaron mientras tanto, no se cobra otra cosa en silencio. */
  expectedTotal: z.number().min(0).nullable(),
});

class SaleError extends Error {}

/** Confirma una venta del local o de Instagram. Los precios y totales se calculan acá: lo que manda el navegador solo elige productos, cantidades y medios. */
export async function confirmSale(input: unknown): Promise<SaleResult> {
  const me = await requireUser();
  const p = saleSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  const d = p.data;
  if (d.discountPercent > 0 && !d.discountReason) return { ok: false, error: "El descuento necesita un motivo." };

  try {
    const res = await db.$transaction(async (tx) => {
      const dup = await tx.sale.findUnique({ where: { requestId: d.requestId }, select: { id: true, number: true, total: true } });
      if (dup) return { id: dup.id, number: dup.number, total: Number(dup.total), pending: false };

      const [settings, channel, methodRows] = await Promise.all([
        tx.settings.findUniqueOrThrow({ where: { id: "main" } }),
        tx.salesChannel.findUnique({ where: { id: d.channelId } }),
        tx.paymentMethod.findMany({ where: { isActive: true, isSystem: false } }),
      ]);
      if (!channel || !channel.isActive || channel.kind === "WEB") throw new SaleError("El canal no es válido.");
      const maxDisc = me.role === "OWNER" ? 100 : Number(settings.sellerMaxDiscount);
      if (d.discountPercent > maxDisc) throw new SaleError(maxDisc > 0 ? `Podés dar hasta ${maxDisc}% de descuento. Para más, que la venta la cargue la dueña.` : "Las vendedoras no pueden dar descuentos. Que la venta la cargue la dueña.");

      // Mismas variantes repetidas se juntan
      const qtyBy = new Map<string, number>();
      for (const l of d.lines) qtyBy.set(l.variantId, (qtyBy.get(l.variantId) ?? 0) + l.qty);
      const variants = await tx.variant.findMany({ where: { id: { in: [...qtyBy.keys()] } }, include: { product: true, size: true } });
      if (variants.length !== qtyBy.size) throw new SaleError("Una de las prendas ya no existe.");
      const lines = variants.map((v) => {
        if (!v.isActive || v.product.status !== "ACTIVE") throw new SaleError(`${v.product.name} (${v.size.name}) ya no está a la venta.`);
        return { v, qty: qtyBy.get(v.id)!, cash: effectiveCash(Number(v.product.cashPrice), v.cashPriceOverride ? Number(v.cashPriceOverride) : null, Number(v.product.discountPercentage)), noSurcharge: v.product.noSurcharge };
      });

      const methods = new Map<string, PricedMethod>(methodRows.map((m) => [m.id, { id: m.id, list: m.priceType === "LIST", feePercent: Number(m.feePercent) }]));
      const rowOf = new Map(methodRows.map((m) => [m.id, m]));
      for (const pay of d.payments) {
        const m = rowOf.get(pay.methodId);
        if (!m) throw new SaleError("Un medio de pago no es válido.");
        if (m.onlyStore && channel.kind !== "STORE") throw new SaleError(`${m.name} solo se usa en el local.`);
        if (m.isStoreCredit && !d.customerId) throw new SaleError("Para usar saldo a favor elegí la clienta.");
      }

      const calc = calcSale({ lines: lines.map((l) => ({ cash: l.cash, qty: l.qty, noSurcharge: l.noSurcharge })), discountPercent: d.discountPercent, payments: d.payments, methods, surchargePercent: Number(settings.listSurchargePercent) });
      if (calc.base <= 0 || calc.target <= 0) throw new SaleError("La venta no tiene importe.");
      if (Math.abs(calc.sumParts - calc.target) > 1) throw new SaleError(calc.sumParts > calc.target ? "Los medios de pago superan el total." : "Falta cubrir parte del total.");

      if (d.expectedTotal != null && Math.abs(calc.total - d.expectedTotal) > 0.5) {
        throw new SaleError(`Los precios cambiaron mientras armabas la venta: el total ahora es ${ars(calc.total)} (en pantalla decía ${ars(d.expectedTotal)}). Revisá y confirmá de nuevo.`);
      }

      // Saldo a favor
      const creditUsed = calc.payments.filter((x) => rowOf.get(x.methodId)?.isStoreCredit).reduce((a, x) => a + x.charged, 0);
      if (creditUsed > 0) {
        // Se bloquea la ficha de la clienta: dos ventas a la vez no pueden gastar el mismo saldo
        await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${d.customerId} FOR UPDATE`;
        const sum = await tx.customerCredit.aggregate({ where: { customerId: d.customerId! }, _sum: { amount: true } });
        if (creditUsed > Number(sum._sum.amount ?? 0) + 0.5) throw new SaleError("El saldo a favor no alcanza.");
      }

      // Número correlativo del canal (la actualización es atómica)
      const ch = await tx.salesChannel.update({ where: { id: channel.id }, data: { nextNumber: { increment: 1 } } });
      const number = `${ch.numberPrefix}-${String(ch.nextNumber - 1).padStart(4, "0")}`;

      const sale = await tx.sale.create({
        data: {
          requestId: d.requestId, channelId: channel.id, number, customerId: d.customerId, sellerId: me.id,
          subtotal: calc.base, discountPercent: d.discountPercent, discountAmount: Math.round(calc.discount * 100) / 100, discountReason: d.discountPercent > 0 ? d.discountReason : null,
          total: calc.total, feesTotal: Math.round(calc.fees * 100) / 100, notes: d.notes || null,
          lines: { create: lines.map((l, i) => ({ variantId: l.v.id, quantity: l.qty, unitPrice: l.cash, noSurcharge: l.noSurcharge, unitCost: l.v.avgCost, lineTotal: calc.lineTotals[i] })) },
          payments: { create: calc.payments.map((x) => ({ methodId: x.methodId, part: x.part, amount: x.charged, feeAmount: Math.round(x.fee * 100) / 100 })) },
        },
      });

      // Stock: el WHERE evita vender de más si dos ventas pasan a la vez
      for (const l of lines) {
        const upd = await tx.variant.updateMany({ where: { id: l.v.id, stock: { gte: l.qty } }, data: { stock: { decrement: l.qty } } });
        if (upd.count === 0) throw new SaleError(`No alcanza el stock de ${l.v.product.name} (${l.v.size.name}).`);
        const after = (await tx.variant.findUniqueOrThrow({ where: { id: l.v.id }, select: { stock: true } })).stock;
        await tx.stockMovement.create({ data: { variantId: l.v.id, delta: -l.qty, type: "SALE", stockAfter: after, unitCost: l.v.avgCost, refType: "Sale", refId: sale.id, userId: me.id, note: number } });
      }
      if (creditUsed > 0) await tx.customerCredit.create({ data: { customerId: d.customerId!, amount: -creditUsed, type: "SALE_PAYMENT", refType: "Sale", refId: sale.id, userId: me.id, note: number } });

      // Web: se toma la unidad allá antes de confirmar. Si ya se vendió online, se lanza WebConflict y todo se deshace.
      const sync = await takeOnWeb(tx, { type: channel.kind === "STORE" ? "LOCAL_SALE" : "DIRECT_SALE", id: sale.id, number }, lines.map((l) => ({ variantId: l.v.id, qty: l.qty })), `take:${d.requestId}`);
      if (sync !== "NOT_REQUIRED") await tx.sale.update({ where: { id: sale.id }, data: { syncStatus: sync } });

      return { id: sale.id, number, total: calc.total, pending: sync === "PENDING" };
    }, { timeout: 20000 });
    if (res.pending) kickOutbox();
    after(() => notifyStockChange(d.lines.map((l) => l.variantId)));
    return { ok: true, id: res.id, number: res.number, total: res.total };
  } catch (e) {
    if (e instanceof SaleError || e instanceof WebConflict) return { ok: false, error: e.message };
    console.error("confirmSale", e);
    return { ok: false, error: "No se pudo registrar la venta. Probá de nuevo." };
  }
}

const customerSchema = z.object({ name: z.string().trim().min(2, "Poné el nombre").max(80), phone: z.string().trim().max(40).optional() });

/** Alta rápida de clienta desde la venta. */
export async function createCustomer(input: unknown): Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }> {
  await requireUser();
  const p = customerSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  const dup = await findDuplicate(p.data.name, p.data.phone);
  if (dup) return { ok: false, error: `Ya existe una clienta con ese nombre o teléfono: ${dup}. Buscala en la lista.` };
  const c = await db.customer.create({ data: { name: p.data.name, phone: p.data.phone || null } });
  return { ok: true, id: c.id, name: c.name };
}

/** Búsqueda de productos para Venta y Cambios (sin costos). */
export async function searchVariants(input: { q: string; cat: string; inStockOnly?: boolean }) {
  await requireUser();
  return findSaleVariants({ q: String(input.q ?? "").slice(0, 80), cat: String(input.cat ?? "").slice(0, 40), inStockOnly: !!input.inStockOnly });
}

export async function searchCustomers(q: string) {
  await requireUser();
  return findCustomers(String(q ?? "").slice(0, 80));
}
