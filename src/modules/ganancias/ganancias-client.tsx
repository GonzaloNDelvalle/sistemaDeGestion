"use client";
import { useUrlFilters } from "@/components/url-filters";
import { ars } from "@/lib/money";
import type { getGanancias } from "./queries";

type Data = Awaited<ReturnType<typeof getGanancias>>;
const pct = (n: number | null) => (n == null ? "—" : `${n.toLocaleString("es-AR", { maximumFractionDigits: 1 })} %`);

function Block({ title, rows }: { title: string; rows: Data["byChannel"] }) {
  return (
    <section className="glass panel">
      <h2 style={{ marginTop: 0, fontSize: 16 }}>{title}</h2>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>{title.replace("Por ", "")}</th><th className="r">Vendido</th><th className="r">Ganancia</th><th className="r">Margen</th></tr></thead><tbody>
        {rows.map((r) => <tr key={r.name}><td>{r.name}</td><td className="r">{ars(r.sold)}</td><td className="r">{r.covered > 0 ? ars(r.profit) : <span className="muted small">sin costo</span>}</td><td className="r">{pct(r.margin)}</td></tr>)}
        {rows.length === 0 && <tr><td colSpan={4} className="muted" style={{ textAlign: "center", padding: 20 }}>Sin ventas en el período.</td></tr>}
      </tbody></table></div>
    </section>
  );
}

export function GananciasClient(d: Data) {
  const f = useUrlFilters();
  const partial = d.coveragePct != null && d.coveragePct < 100;
  return (
    <>
      <section className="glass panel" style={{ marginBottom: 14 }}>
        <div className="filters" style={{ marginBottom: 0 }}>
          <label className="field">Desde<input type="date" value={d.desde} onChange={(e) => f.set({ desde: e.target.value || null })} /></label>
          <label className="field">Hasta<input type="date" value={d.hasta} onChange={(e) => f.set({ hasta: e.target.value || null })} /></label>
        </div>
      </section>
      <div className="kpis">
        <div className="kpi"><div className="eyebrow">Total vendido</div><div className="mid">{ars(d.sold)}</div><div className="muted small">{d.sales} ventas{d.refunded > 0 ? ` · devoluciones ${ars(d.refunded)}` : ""}</div></div>
        <div className="kpi"><div className="eyebrow">Ganancia de lo que tiene costo</div><div className="mid">{ars(d.profit)}</div><div className="muted small">ya restadas las comisiones</div></div>
        <div className="kpi"><div className="eyebrow">Ventas con costo</div><div className="mid" style={{ color: partial ? "var(--warn)" : "inherit" }}>{pct(d.coveragePct)}</div><div className="muted small">del total vendido</div></div>
        <div className="kpi"><div className="eyebrow">Gastos</div><div className="mid">{ars(d.expenses)}</div><div className="muted small">fijos {ars(d.fixedExpenses)}</div></div>
        <div className="kpi"><div className="eyebrow">Resultado</div><div className="mid" style={{ color: d.result < 0 ? "var(--bad)" : "inherit" }}>{ars(d.result)}</div><div className="muted small">ganancia − gastos</div></div>
      </div>
      {partial && <p className="small" role="status" style={{ color: "var(--warn)" }}>Ojo: solo el {pct(d.coveragePct)} de lo vendido tiene costo cargado. La ganancia y el resultado están calculados sobre esa parte; cargá los costos en Compras y costos para verlos completos.</p>}
      <div style={{ display: "grid", gap: 14 }}>
        <Block title="Por canal" rows={d.byChannel} />
        <Block title="Por categoría" rows={d.byCategory} />
        <Block title="Por producto" rows={d.byProduct.slice(0, 15)} />
        <section className="glass panel">
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Por medio de pago</h2>
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Medio</th><th className="r">Cobrado</th><th className="r">Comisiones</th></tr></thead><tbody>
            {d.byMethod.map((m) => <tr key={m.name}><td>{m.name}</td><td className="r">{ars(m.amount)}</td><td className="r">{ars(m.fees)}</td></tr>)}
            {d.byMethod.length === 0 && <tr><td colSpan={3} className="muted" style={{ textAlign: "center", padding: 20 }}>Sin cobros en el período.</td></tr>}
          </tbody></table></div>
        </section>
        {d.lowMargin.length > 0 && (
          <section className="glass panel">
            <h2 style={{ marginTop: 0, fontSize: 16 }}>Margen bajo (menos de {pct(d.lowMarginPct)})</h2>
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Producto</th><th className="r">Vendido</th><th className="r">Margen</th></tr></thead><tbody>
              {d.lowMargin.map((p) => <tr key={p.name}><td>{p.name}</td><td className="r">{ars(p.sold)}</td><td className="r"><span className="tag warn">{pct(p.margin)}</span></td></tr>)}
            </tbody></table></div>
          </section>)}
      </div>
    </>
  );
}
