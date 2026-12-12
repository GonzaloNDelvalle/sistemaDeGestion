import Link from "next/link";
import { Suspense } from "react";
import { ars } from "@/lib/money";
import { one } from "@/lib/paging";
import { requireRole } from "@/lib/session";
import { getGanancias } from "@/modules/ganancias/queries";
import { periodRange } from "@/modules/movil/queries";

const PERIODS = [["hoy", "Hoy"], ["7d", "7 días"], ["mes", "Este mes"]] as const;
const pct = (n: number | null) => (n == null ? "—" : `${n.toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`);

export default function MobileGanancia({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={null}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

async function Body({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("OWNER");
  const asked = one((await searchParams).p);
  const p = PERIODS.some(([k]) => k === asked) ? asked : "mes";
  const { from, to } = periodRange(p);
  const d = await getGanancias(from, to);
  const partial = d.coveragePct != null && d.coveragePct < 100;
  const max = Math.max(1, ...d.byChannel.map((c) => c.sold));
  return (
    <main className="mx-main">
      <h1>Ganancia</h1>
      <div className="mx-seg" role="group" aria-label="Período">
        {PERIODS.map(([k, l]) => <Link key={k} href={`/m/ganancia?p=${k}`} className={p === k ? "on" : ""} aria-current={p === k ? "true" : undefined} replace>{l}</Link>)}
      </div>

      <section className="mx-hero">
        <div className="eyebrow">Ganancia (de lo que tiene costo)</div>
        <div className="big num">{ars(d.profit)}</div>
        <div className="sub"><span className="pill-d">{pct(d.coveragePct)} con costo</span>vendido {ars(d.sold)}</div>
      </section>
      {partial && <p className="small" style={{ color: "var(--warn)", margin: 0 }}>Solo el {pct(d.coveragePct)} de lo vendido tiene costo cargado. Cargalo en Compras y costos (versión completa) para ver la ganancia completa.</p>}

      <div className="mx-kpis">
        <div className="mx-card sm mx-kpi"><div className="l">Gastos</div><div className="v num">{ars(d.expenses)}</div></div>
        <div className="mx-card sm mx-kpi"><div className="l">Resultado</div><div className="v num" style={{ color: d.result < 0 ? "var(--bad)" : undefined }}>{ars(d.result)}</div></div>
      </div>

      <section className="mx-card">
        <h2>Por canal</h2>
        {d.byChannel.length === 0 ? <p className="mx-empty" style={{ padding: 8 }}>Sin ventas en el período.</p> : (
          <ul className="mx-list">
            {d.byChannel.map((c) => (
              <li key={c.name} style={{ display: "grid", gap: 6 }}>
                <span className="mx-row"><strong>{c.name}</strong><span className="num">{ars(c.sold)}</span></span>
                <span className="mx-bar"><i style={{ width: `${Math.round((c.sold / max) * 100)}%` }} /></span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mx-card">
        <h2>Lo que más se vendió</h2>
        {d.byProduct.length === 0 ? <p className="mx-empty" style={{ padding: 8 }}>Sin ventas.</p> : (
          <ul className="mx-list">
            {d.byProduct.slice(0, 5).map((r) => <li key={r.name}><span style={{ minWidth: 0 }}><strong>{r.name}</strong><span className="sub">{r.margin == null ? "sin costo" : `margen ${pct(r.margin)}`}</span></span><strong className="num">{ars(r.sold)}</strong></li>)}
          </ul>
        )}
      </section>
    </main>
  );
}
