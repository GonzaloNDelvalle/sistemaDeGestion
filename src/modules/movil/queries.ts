import "server-only";
import { startOfDayAR } from "@/lib/dates";
import { db } from "@/lib/db";
import type { Role } from "@/lib/session";
import { getGanancias } from "@/modules/ganancias/queries";
import { getHome } from "@/modules/inicio/queries";

/** Datos de la pantalla de Inicio del celular: lo cobrado hoy contra ayer, últimas ventas y lo que hay que reponer. */
export async function getMobileHome(role: Role) {
  const since = startOfDayAR(0), prev = startOfDayAR(1);
  const ymd = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  const [home, yest, last, profit] = await Promise.all([
    getHome(role),
    db.salePayment.aggregate({ where: { sale: { status: "CONFIRMED", createdAt: { gte: prev, lt: since } }, method: { isSystem: false } }, _sum: { amount: true } }),
    db.sale.findMany({ where: { status: "CONFIRMED" }, orderBy: { createdAt: "desc" }, take: 4, include: { channel: true } }),
    role === "OWNER" ? getGanancias(ymd, ymd) : Promise.resolve(null),
  ]);
  const y = Number(yest._sum.amount ?? 0);
  return {
    home, yesterday: y,
    delta: y > 0 ? Math.round(((home.collected - y) / y) * 100) : null,
    last: last.map((s) => ({ id: s.id, number: s.number, channel: s.channel.name, at: s.createdAt.toISOString(), total: Number(s.total) })),
    profit: profit ? { value: profit.profit, coverage: profit.coveragePct } : null,
  };
}

/** Desde/hasta (días de Argentina) de los períodos de la pantalla Ganancia del celular. */
export function periodRange(p: string): { from: string; to: string } {
  const ar = new Date(Date.now() - 3 * 3600_000);
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const to = ymd(ar);
  return { from: p === "hoy" ? to : p === "7d" ? ymd(new Date(ar.getTime() - 6 * 86400_000)) : `${to.slice(0, 8)}01`, to };
}
