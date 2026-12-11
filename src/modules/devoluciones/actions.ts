"use server";
import { kickOutbox, queueStockAdjust, takeOnWeb, WebConflict } from "@/modules/conector/outbox";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole, requireUser } from "@/lib/session";
import { calcSale, effectiveCash, type PricedMethod } from "@/modules/ventas/pricing";

class RetError extends Error {}

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
/** Recibe las prendas de una devolución: en buen estado vuelven al stock; dañadas quedan como merma y no vuelven. */
async function applyReceipt(tx: Tx, ret: { id: string; number: string; lines: { id: string; variantId: string; quantity: number }[] }, conditionOf: (lineId: string) => "OK" | "DAMAGED" | undefined, userId: string) {
  const back: { variantId: string; delta: number }[] = [];
  for (const l of ret.lines) {
    const c = conditionOf(l.id);
    if (!c) throw new RetError("Falta revisar una prenda.");
    await tx.returnLine.update({ where: { id: l.id }, data: { condition: c } });
    if (c === "OK") {
      const v = await tx.variant.update({ where: { id: l.variantId }, data: { stock: { increment: l.quantity } }, select: { stock: true } });
      await tx.stockMovement.create({ data: { variantId: l.variantId, delta: l.quantity, type: "RETURN", stockAfter: v.stock, refType: "Return", refId: ret.id, userId, note: ret.number } });
      back.push({ variantId: l.variantId, delta: l.quantity });
    } else {
      const v = await tx.variant.findUniqueOrThrow({ where: { id: l.variantId }, select: { stock: true } });
      await tx.stockMovement.create({ data: { variantId: l.variantId, delta: 0, type: "SHRINKAGE", stockAfter: v.stock, refType: "Return", refId: ret.id, userId, note: `${ret.number} (dañada, no vuelve al stock)` } });
    }
  }
  // La prenda volvió al stock: la web también la suma
  await queueStockAdjust(tx, { type: "RETURN", id: ret.id, number: ret.number }, back);
}

/* ===== Buscar la venta original ===== */
export type FoundSale = {
  id: string; number: string; at: string; channel: string; channelKind: string; customerId: string | null; customerName: string | null; total: number; pay: string;
  lines: { id: string; variantId: string; name: string; size: string; color: string | null; hex: string | null; sold: number; left: number; refundable: number }[];
};

/** Busca ventas por número o por nombre de clienta, con lo que todavía se puede devolver de cada línea. */
export async function searchSales(query: string): Promise<FoundSale[]> {
  await requireUser();
  const q = String(query ?? "").trim().slice(0, 60);
  const sales = await db.sale.findMany({
    where: { status: "CONFIRMED", isHistorical: false, ...(q ? { OR: [{ number: { contains: q, mode: "insensitive" } }, { customer: { name: { contains: q, mode: "insensitive" } } }] } : {}) },
    orderBy: { createdAt: "desc" }, take: 8,
    include: {
      channel: true, customer: true, payments: { include: { method: true } },
      lines: { include: { variant: { include: { product: true, size: true, color: true } }, returnLines: { where: { return: { status: { not: "CANCELLED" } } } } } },
    },
  });
  return sales.map((s) => ({
    id: s.id, number: s.number, at: s.createdAt.toISOString(), channel: s.channel.name, channelKind: s.channel.kind, customerId: s.customerId, customerName: s.customer?.name ?? null,
    total: Number(s.total), pay: s.payments.map((p) => p.method.name).join(" + "),
    lines: s.lines.map((l) => {
      const back = l.returnLines.reduce((a, r) => a + r.quantity, 0), backAmt = l.returnLines.reduce((a, r) => a + Number(r.amount), 0);
      return { id: l.id, variantId: l.variantId, name: l.variant.product.name, size: l.variant.size.name, color: l.variant.color?.name ?? null, hex: l.variant.color?.hexCode ?? null, sold: l.quantity, left: l.quantity - back, refundable: Number(l.lineTotal) - backAmt };
    }),
  }));
}

/* ===== Registrar ===== */
export type RegisterResult = { ok: true; number: string; exchangeSale: string | null } | { ok: false; error: string };

const schema = z.object({
  requestId: z.string().min(8).max(80),
  saleId: z.string().min(1),
  kind: z.enum(["RETURN", "EXCHANGE"]),
  lines: z.array(z.object({ saleLineId: z.string().min(1), qty: z.number().int().min(1).max(1000) })).min(1, "Elegí al menos una prenda a devolver").max(50),
  reason: z.string().trim().min(1, "Poné el motivo").max(120),
  /** Qué se hace con el dinero a favor de la clienta (devolución, o diferencia a devolver en un cambio). */
  resolution: z.enum(["REFUND", "CREDIT"]).nullable(),
  refundVia: z.enum(["same", "cash", "transfer"]).nullable(),
  customerId: z.string().nullable(),
  /** Si la prenda ya está en el local: se recibe en el momento (estado de todas las prendas). */
  receiveNow: z.enum(["OK", "DAMAGED"]).nullable(),
  exchange: z.object({ lines: z.array(z.object({ variantId: z.string().min(1), qty: z.number().int().min(1).max(1000) })).min(1, "Elegí la prenda que se lleva").max(50), methodId: z.string().min(1) }).nullable(),
});
const VIA: Record<string, string> = { same: "Mismo medio de la venta", cash: "Efectivo", transfer: "Transferencia" };

/** Registra una devolución o un cambio. La prenda devuelta queda pendiente de recibir: el stock vuelve al recibirla y revisarla. */
export async function registerReturn(input: unknown): Promise<RegisterResult> {
  const me = await requireUser();
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  const d = p.data;
  if (d.kind === "EXCHANGE" && !d.exchange) return { ok: false, error: "Elegí la prenda que se lleva" };

  try {
    const res = await db.$transaction(async (tx) => {
      const dup = await tx.return.findUnique({ where: { requestId: d.requestId }, select: { number: true, exchangeSale: { select: { number: true } } } });
      if (dup) return { number: dup.number, exchangeSale: dup.exchangeSale?.number ?? null };

      const sale = await tx.sale.findUnique({ where: { id: d.saleId }, include: { channel: true, lines: { include: { returnLines: { where: { return: { status: { not: "CANCELLED" } } } } } } } });
      if (!sale || sale.status !== "CONFIRMED") throw new RetError("La venta no existe o está anulada.");

      // Lo que se devuelve: no más de lo que quedaba por devolver de cada línea
      const retLines = d.lines.map((x) => {
        const l = sale.lines.find((y) => y.id === x.saleLineId);
        if (!l) throw new RetError("Una prenda no pertenece a esa venta.");
        const back = l.returnLines.reduce((a, r) => a + r.quantity, 0), backAmt = l.returnLines.reduce((a, r) => a + Number(r.amount), 0);
        const left = l.quantity - back;
        if (x.qty > left) throw new RetError(left <= 0 ? "Esa prenda ya fue devuelta completa." : `De esa prenda solo quedan ${left} por devolver.`);
        const refundable = Number(l.lineTotal) - backAmt;
        const amount = x.qty === left ? refundable : Math.round((refundable * x.qty) / left);
        return { line: l, qty: x.qty, amount };
      });
      if (new Set(d.lines.map((x) => x.saleLineId)).size !== d.lines.length) throw new RetError("Una prenda está repetida.");
      const R = retLines.reduce((a, x) => a + x.amount, 0);

      let customerId = d.customerId ?? sale.customerId;
      if (customerId && !(await tx.customer.findUnique({ where: { id: customerId }, select: { id: true } }))) customerId = null;

      let exchangeSaleId: string | null = null, exchangeNumber: string | null = null;
      let refundAmount = 0, creditAmount = 0, leftover = 0;

      if (d.kind === "EXCHANGE") {
        const ex = d.exchange!;
        const [settings, methodRows, sysMethod] = await Promise.all([
          tx.settings.findUniqueOrThrow({ where: { id: "main" } }),
          tx.paymentMethod.findMany({ where: { isActive: true, isSystem: false } }),
          tx.paymentMethod.findUnique({ where: { name: "Crédito por cambio" } }),
        ]);
        if (!sysMethod) throw new RetError("Falta la carga inicial (db:seed).");
        const method = methodRows.find((m) => m.id === ex.methodId);
        if (!method || method.isStoreCredit) throw new RetError("Elegí un medio de pago válido para la diferencia.");
        const channel = sale.channel.kind === "WEB" ? await tx.salesChannel.findFirst({ where: { kind: "STORE", isActive: true } }) : sale.channel;
        if (!channel) throw new RetError("No hay un canal de venta para el cambio.");
        if (method.onlyStore && channel.kind !== "STORE") throw new RetError(`${method.name} solo se usa en el local.`);

        const qtyBy = new Map<string, number>();
        for (const l of ex.lines) qtyBy.set(l.variantId, (qtyBy.get(l.variantId) ?? 0) + l.qty);
        const variants = await tx.variant.findMany({ where: { id: { in: [...qtyBy.keys()] } }, include: { product: true, size: true } });
        if (variants.length !== qtyBy.size) throw new RetError("Una de las prendas ya no existe.");
        const nl = variants.map((v) => {
          if (!v.isActive || v.product.status !== "ACTIVE") throw new RetError(`${v.product.name} (${v.size.name}) ya no está a la venta.`);
          return { v, qty: qtyBy.get(v.id)!, cash: effectiveCash(Number(v.product.cashPrice), v.cashPriceOverride ? Number(v.cashPriceOverride) : null, Number(v.product.discountPercentage)), noSurcharge: v.product.noSurcharge };
        });
        const methods = new Map<string, PricedMethod>([[method.id, { id: method.id, list: method.priceType === "LIST", feePercent: Number(method.feePercent) }]]);
        const calc = calcSale({ lines: nl.map((l) => ({ cash: l.cash, qty: l.qty, noSurcharge: l.noSurcharge })), discountPercent: 0, payments: [{ methodId: method.id, part: null }], methods, surchargePercent: Number(settings.listSurchargePercent) });
        const newTotal = calc.total, diff = newTotal - R;
        if (diff <= 0) leftover = -diff;

        const applied = Math.min(R, newTotal), extra = Math.max(diff, 0);
        const fee = (extra * Number(method.feePercent)) / 100;
        const ch = await tx.salesChannel.update({ where: { id: channel.id }, data: { nextNumber: { increment: 1 } } });
        exchangeNumber = `${ch.numberPrefix}-${String(ch.nextNumber - 1).padStart(4, "0")}`;
        const ns = await tx.sale.create({
          data: {
            requestId: `ex-${d.requestId}`, channelId: channel.id, number: exchangeNumber, customerId, sellerId: me.id,
            subtotal: calc.base, total: newTotal, feesTotal: Math.round(fee * 100) / 100, notes: "Cambio",
            lines: { create: nl.map((l, i) => ({ variantId: l.v.id, quantity: l.qty, unitPrice: l.cash, noSurcharge: l.noSurcharge, unitCost: l.v.avgCost, lineTotal: calc.lineTotals[i] })) },
            payments: { create: [{ methodId: sysMethod.id, part: applied, amount: applied, feeAmount: 0 }, ...(extra > 0 ? [{ methodId: method.id, part: extra, amount: extra, feeAmount: Math.round(fee * 100) / 100 }] : [])] },
          },
        });
        exchangeSaleId = ns.id;
        for (const l of nl) {
          const upd = await tx.variant.updateMany({ where: { id: l.v.id, stock: { gte: l.qty } }, data: { stock: { decrement: l.qty } } });
          if (upd.count === 0) throw new RetError(`No alcanza el stock de ${l.v.product.name} (${l.v.size.name}).`);
          const after = (await tx.variant.findUniqueOrThrow({ where: { id: l.v.id }, select: { stock: true } })).stock;
          await tx.stockMovement.create({ data: { variantId: l.v.id, delta: -l.qty, type: "SALE", stockAfter: after, unitCost: l.v.avgCost, refType: "Sale", refId: ns.id, userId: me.id, note: `${exchangeNumber} (cambio)` } });
        }
        const sync = await takeOnWeb(tx, { type: "LOCAL_SALE", id: ns.id, number: exchangeNumber }, nl.map((l) => ({ variantId: l.v.id, qty: l.qty })), `take:ex-${d.requestId}`);
        if (sync !== "NOT_REQUIRED") await tx.sale.update({ where: { id: ns.id }, data: { syncStatus: sync } });
      } else leftover = R;

      // Dinero a favor de la clienta: reintegro o saldo
      if (leftover > 0.5) {
        if (!d.resolution) throw new RetError("Elegí si es reintegro o saldo a favor.");
        if (d.resolution === "REFUND" && me.role !== "OWNER" && !(await tx.settings.findUniqueOrThrow({ where: { id: "main" }, select: { sellerCanRefund: true } })).sellerCanRefund) {
          throw new RetError("Los reintegros de dinero los registra la dueña. Podés dejar saldo a favor o hacer un cambio.");
        }
        if (d.resolution === "CREDIT") { if (!customerId) throw new RetError("Para dejar saldo a favor elegí la clienta."); creditAmount = leftover; }
        else refundAmount = leftover;
      }

      const key = d.kind === "EXCHANGE" ? "C" : "R";
      const c = await tx.counter.upsert({ where: { key: `return-${key}` }, create: { key: `return-${key}`, next: 2 }, update: { next: { increment: 1 } } });
      const number = `${key}-${String(c.next - 1).padStart(4, "0")}`;
      const ret = await tx.return.create({
        data: {
          requestId: d.requestId, number, saleId: sale.id, kind: d.kind === "EXCHANGE" ? "EXCHANGE" : d.resolution === "CREDIT" ? "CREDIT" : "REFUND",
          amount: R, refundAmount, creditAmount, refundVia: refundAmount > 0 ? VIA[d.refundVia ?? "same"] : null, customerId, reason: d.reason, exchangeSaleId, userId: me.id,
          lines: { create: retLines.map((x) => ({ saleLineId: x.line.id, variantId: x.line.variantId, quantity: x.qty, amount: x.amount })) },
        },
        include: { lines: true },
      });
      if (d.receiveNow) {
        await tx.return.update({ where: { id: ret.id }, data: { status: "RECEIVED", receivedAt: new Date(), receivedById: me.id } });
        await applyReceipt(tx, ret, () => d.receiveNow!, me.id);
      }
      if (creditAmount > 0) await tx.customerCredit.create({ data: { customerId: customerId!, amount: creditAmount, type: "RETURN", refType: "Return", refId: ret.id, userId: me.id, note: number } });
      return { number, exchangeSale: exchangeNumber };
    }, { timeout: 20000 });
    kickOutbox();
    return { ok: true, ...res };
  } catch (e) {
    if (e instanceof RetError || e instanceof WebConflict) return { ok: false, error: e.message };
    console.error("registerReturn", e);
    return { ok: false, error: "No se pudo registrar. Probá de nuevo." };
  }
}

/* ===== Recibir y revisar ===== */
const recvSchema = z.object({ returnId: z.string().min(1), conditions: z.array(z.object({ lineId: z.string().min(1), condition: z.enum(["OK", "DAMAGED"]) })).min(1) });

/** La prenda llegó: en buen estado vuelve al stock; dañada queda como merma y no vuelve. */
export async function receiveReturn(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireUser();
  const p = recvSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Datos inválidos" };
  try {
    await db.$transaction(async (tx) => {
      // Marca primero: si dos personas reciben a la vez, solo una pasa
      const claimed = await tx.return.updateMany({ where: { id: p.data.returnId, status: "PENDING_RECEIPT" }, data: { status: "RECEIVED", receivedAt: new Date(), receivedById: me.id } });
      if (claimed.count === 0) throw new RetError("Esta devolución ya fue recibida o cancelada.");
      const ret = await tx.return.findUniqueOrThrow({ where: { id: p.data.returnId }, include: { lines: true } });
      await applyReceipt(tx, ret, (id) => p.data.conditions.find((x) => x.lineId === id)?.condition, me.id);
    }, { timeout: 20000 });
    kickOutbox();
    return { ok: true };
  } catch (e) {
    if (e instanceof RetError) return { ok: false, error: e.message };
    console.error("receiveReturn", e);
    return { ok: false, error: "No se pudo registrar la recepción." };
  }
}

/* ===== Cancelar una devolución que todavía no se recibió ===== */
/** Solo la dueña. Libera las prendas para poder devolverlas de nuevo y, si se había dejado saldo a favor, lo descuenta (si la clienta ya lo usó, no se puede). El reintegro de dinero, si se entregó, se resuelve a mano. */
export async function cancelReturn(returnId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireRole("OWNER");
  try {
    await db.$transaction(async (tx) => {
      const ret = await tx.return.findUnique({ where: { id: returnId } });
      if (!ret) throw new RetError("La devolución no existe.");
      if (ret.kind === "EXCHANGE") throw new RetError("Un cambio no se cancela: la prenda nueva ya se vendió. Registrá una devolución de esa venta.");
      if (ret.status !== "PENDING_RECEIPT") throw new RetError(ret.status === "RECEIVED" ? "Ya se recibió: no se puede cancelar." : "Ya estaba cancelada.");
      const claimed = await tx.return.updateMany({ where: { id: ret.id, status: "PENDING_RECEIPT" }, data: { status: "CANCELLED" } });
      if (claimed.count === 0) throw new RetError("La devolución cambió mientras tanto. Actualizá la pantalla.");
      const credit = Number(ret.creditAmount);
      if (credit > 0 && ret.customerId) {
        await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${ret.customerId} FOR UPDATE`;
        const sum = await tx.customerCredit.aggregate({ where: { customerId: ret.customerId }, _sum: { amount: true } });
        if (Number(sum._sum.amount ?? 0) + 0.5 < credit) throw new RetError("La clienta ya usó ese saldo a favor: no se puede cancelar.");
        await tx.customerCredit.create({ data: { customerId: ret.customerId, amount: -credit, type: "MANUAL", refType: "Return", refId: ret.id, userId: me.id, note: `${ret.number} cancelada` } });
      }
    }, { timeout: 20000 });
    return { ok: true };
  } catch (e) {
    if (e instanceof RetError) return { ok: false, error: e.message };
    console.error("cancelReturn", e);
    return { ok: false, error: "No se pudo cancelar." };
  }
}
