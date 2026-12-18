import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { categoryLabel } from "@/lib/categories";
import { getCurrentUser } from "@/lib/session";

export const maxDuration = 60;

const TZ = "America/Argentina/Buenos_Aires";
const fmt = (d: Date | null) => (d ? d.toLocaleString("es-AR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }) : "");
const day = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ }); // AAAA-MM-DD
const n = (v: unknown) => (v == null ? null : Number(v));

function sheet(wb: ExcelJS.Workbook, name: string, cols: { h: string; w: number; money?: boolean }[], rows: unknown[][]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = cols.map((c, i) => ({ header: c.h, key: String(i), width: c.w, style: c.money ? { numFmt: '"$" #,##0' } : {} }));
  ws.getRow(1).font = { bold: true };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  for (const r of rows) ws.addRow(r);
}

/** Respaldo completo en Excel: catálogo y stock, ventas con su detalle, devoluciones, clientas y movimientos de stock. Solo la dueña. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "OWNER") return new Response("Solo la dueña puede exportar.", { status: 403 });

  const [settings, variants, sales, returns, customers, credits, moves] = await Promise.all([
    db.settings.findUniqueOrThrow({ where: { id: "main" } }),
    db.variant.findMany({ include: { product: { include: { category: { include: { parent: true } } } }, size: true, color: true }, orderBy: [{ product: { name: "asc" } }, { sku: "asc" }] }),
    db.sale.findMany({ orderBy: { createdAt: "asc" }, include: { channel: true, customer: true, seller: { select: { name: true } }, payments: { include: { method: true } }, lines: { include: { variant: { include: { product: true, size: true, color: true } } } } } }),
    db.return.findMany({ orderBy: { createdAt: "asc" }, include: { sale: { select: { number: true } }, customer: true } }),
    db.customer.findMany({ orderBy: { name: "asc" } }),
    db.customerCredit.groupBy({ by: ["customerId"], _sum: { amount: true } }),
    db.stockMovement.findMany({ orderBy: { createdAt: "asc" }, include: { variant: { select: { sku: true } } } }),
  ]);
  const bal = new Map(credits.map((c) => [c.customerId, Number(c._sum.amount ?? 0)]));
  const sur = Number(settings.listSurchargePercent);

  const wb = new ExcelJS.Workbook();
  wb.creator = settings.brandName; wb.created = new Date();

  sheet(wb, "Productos", [
    { h: "SKU", w: 26 }, { h: "Producto", w: 34 }, { h: "Categoría", w: 24 }, { h: "Talle", w: 9 }, { h: "Color", w: 18 },
    { h: "Precio ef./transf.", w: 16, money: true }, { h: "Precio lista", w: 14, money: true }, { h: "Desc. %", w: 9 }, { h: "Precio propio de la variante", w: 16, money: true },
    { h: "Sin recargo", w: 11 }, { h: "En la web", w: 10 }, { h: "Stock", w: 8 }, { h: "Mínimo", w: 8 }, { h: "Costo promedio", w: 14, money: true }, { h: "Estado", w: 11 },
  ], variants.map((v) => {
    const cash = Math.round((n(v.cashPriceOverride) ?? Number(v.product.cashPrice)) * (1 - Number(v.product.discountPercentage) / 100));
    const c = v.product.category;
    return [v.sku, v.product.name, categoryLabel(c), v.size.name, v.color?.name ?? "", cash, v.product.noSurcharge ? cash : Math.round(cash * (1 + sur / 100)),
      n(v.product.discountPercentage), n(v.cashPriceOverride), v.product.noSurcharge ? "Sí" : "No", v.product.syncToWeb ? "Sí" : "No", v.stock, v.minStock ?? settings.defaultMinStock, n(v.avgCost), v.isActive && v.product.status === "ACTIVE" ? "Activo" : "Archivado"];
  }));

  sheet(wb, "Ventas", [
    { h: "Número", w: 10 }, { h: "Fecha", w: 17 }, { h: "Canal", w: 11 }, { h: "Clienta", w: 22 }, { h: "Vendedora", w: 16 }, { h: "Estado", w: 10 },
    { h: "Subtotal ef.", w: 13, money: true }, { h: "Desc. %", w: 8 }, { h: "Motivo del descuento", w: 22 }, { h: "Total cobrado", w: 14, money: true }, { h: "Comisiones", w: 12, money: true }, { h: "Medios de pago", w: 36 }, { h: "Nota", w: 26 }, { h: "Origen", w: 12 },
  ], sales.map((s) => [s.number, fmt(s.createdAt), s.channel.name, s.customer?.name ?? "", s.seller.name, s.status === "VOIDED" ? `Anulada: ${s.voidReason ?? ""}` : "Confirmada",
    Number(s.subtotal), Number(s.discountPercent), s.discountReason ?? "", Number(s.total), Number(s.feesTotal), s.payments.map((p) => `${p.method.name} ${Math.round(Number(p.amount))}`).join(" + "), s.notes ?? "", s.isHistorical ? "Planilla" : "Sistema"]));

  sheet(wb, "Detalle de ventas", [
    { h: "Venta", w: 10 }, { h: "Estado", w: 10 }, { h: "SKU", w: 26 }, { h: "Producto", w: 34 }, { h: "Talle", w: 9 }, { h: "Color", w: 18 }, { h: "Cantidad", w: 9 },
    { h: "Precio unit. ef.", w: 14, money: true }, { h: "Total de la línea", w: 15, money: true }, { h: "Costo unit.", w: 12, money: true },
  ], sales.flatMap((s) => s.lines.map((l) => [s.number, s.status === "VOIDED" ? "Anulada" : "Confirmada", l.variant.sku, l.variant.product.name, l.variant.size.name, l.variant.color?.name ?? "", l.quantity, Number(l.unitPrice), Number(l.lineTotal), n(l.unitCost)])));

  sheet(wb, "Devoluciones y cambios", [
    { h: "Número", w: 10 }, { h: "Fecha", w: 17 }, { h: "Venta original", w: 13 }, { h: "Tipo", w: 12 }, { h: "Estado", w: 18 }, { h: "Valor devuelto", w: 14, money: true },
    { h: "Reintegro", w: 12, money: true }, { h: "Saldo a favor", w: 13, money: true }, { h: "Medio del reintegro", w: 22 }, { h: "Motivo", w: 24 }, { h: "Clienta", w: 22 },
  ], returns.map((r) => [r.number, fmt(r.createdAt), r.sale.number, r.kind === "EXCHANGE" ? "Cambio" : "Devolución", r.status === "PENDING_RECEIPT" ? "Pendiente de recibir" : r.status === "RECEIVED" ? "Recibida" : "Cancelada",
    Number(r.amount), Number(r.refundAmount), Number(r.creditAmount), r.refundVia ?? "", r.reason, r.customer?.name ?? ""]));

  sheet(wb, "Clientas", [{ h: "Nombre", w: 28 }, { h: "Teléfono", w: 18 }, { h: "Email", w: 28 }, { h: "Saldo a favor", w: 14, money: true }, { h: "Notas", w: 30 }],
    customers.map((c) => [c.name, c.phone ?? "", c.email ?? "", bal.get(c.id) ?? 0, c.notes ?? ""]));

  sheet(wb, "Movimientos de stock", [{ h: "Fecha", w: 17 }, { h: "SKU", w: 26 }, { h: "Tipo", w: 14 }, { h: "Cantidad", w: 9 }, { h: "Stock luego", w: 11 }, { h: "Nota", w: 40 }],
    moves.map((m) => [fmt(m.createdAt), m.variant.sku, m.type, m.delta, m.stockAfter, m.note ?? ""]));

  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="respaldo-${day()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
