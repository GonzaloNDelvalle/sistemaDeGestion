import "server-only";
import { db } from "@/lib/db";
import { categoryLabel } from "@/lib/categories";
import { buildReport, type ReturnIn, type SaleIn } from "./report";

const AR = 3 * 3600_000;
const ymd = (d: Date) => new Date(d.getTime() - AR).toISOString().slice(0, 10);
const valid = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** Rango por defecto: el mes en curso. Las fechas se leen como días de Argentina (de 00:00 a 24:00). */
export function periodOf(desde: string, hasta: string) {
  const now = new Date(Date.now() - AR);
  const first = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
  let a = valid(desde) ? desde : first, b = valid(hasta) ? hasta : ymd(new Date());
  if (a > b) [a, b] = [b, a];
  return { desde: a, hasta: b, from: new Date(Date.parse(`${a}T00:00:00.000Z`) + AR), to: new Date(Date.parse(`${b}T00:00:00.000Z`) + AR + 24 * 3600_000) };
}

export async function getGanancias(desdeRaw: string, hastaRaw: string) {
  const { desde, hasta, from, to } = periodOf(desdeRaw, hastaRaw);
  const range = { gte: from, lt: to };
  const [s, sales, returns, expenses] = await Promise.all([
    db.settings.findUniqueOrThrow({ where: { id: "main" } }),
    db.sale.findMany({
      where: { status: "CONFIRMED", createdAt: range },
      include: { channel: true, payments: { include: { method: true } }, lines: { include: { variant: { include: { product: { include: { category: { include: { parent: true } } } } } } } } },
    }),
    db.return.findMany({
      where: { status: { not: "CANCELLED" }, createdAt: range },
      include: { lines: { include: { saleLine: true, variant: { include: { product: { include: { category: { include: { parent: true } } } } } } } } },
    }),
    db.expense.findMany({ where: { voidedAt: null, date: range }, select: { amount: true, isFixed: true } }),
  ]);
  const saleIn: SaleIn[] = sales.map((x) => ({
    channel: x.channel.name, total: Number(x.total), fees: Number(x.feesTotal),
    lines: x.lines.map((l) => ({ product: l.variant.product.name, category: categoryLabel(l.variant.product.category), qty: l.quantity, lineTotal: Number(l.lineTotal), unitCost: l.unitCost ? Number(l.unitCost) : null })),
    payments: x.payments.map((p) => ({ method: p.method.name, amount: Number(p.amount), fee: Number(p.feeAmount) })),
  }));
  const retIn: ReturnIn[] = returns.map((r) => ({
    amount: Number(r.amount),
    lines: r.lines.map((l) => ({ product: l.variant.product.name, category: categoryLabel(l.variant.product.category), qty: l.quantity, amount: Number(l.amount), unitCost: l.saleLine.unitCost ? Number(l.saleLine.unitCost) : null })),
  }));
  const report = buildReport(saleIn, retIn, expenses.map((e) => ({ amount: Number(e.amount), isFixed: e.isFixed })));
  const low = Number(s.lowMarginPercent);
  return { desde, hasta, ...report, lowMarginPct: low, lowMargin: report.byProduct.filter((p) => p.margin != null && p.covered > 0 && p.margin < low).sort((a, b) => (a.margin ?? 0) - (b.margin ?? 0)).slice(0, 15) };
}
