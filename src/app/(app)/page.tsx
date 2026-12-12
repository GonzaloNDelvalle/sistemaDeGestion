import Link from "next/link";
import { Suspense } from "react";
import { ars } from "@/lib/money";
import { requireUser } from "@/lib/session";
import { getHome } from "@/modules/inicio/queries";

export default function Home() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const user = await requireUser();
  const h = await getHome(user.role);
  return (
    <>
      <div className="top"><div><h1>Hola, {user.name}</h1><p className="muted">Así va el día.</p></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link className="btn primary" href="/venta">+ Nueva venta</Link>
          <Link className="btn" href="/ventas">Ventas de hoy</Link>
          <Link className="btn" href="/stock">Stock</Link>
        </div>
      </div>

      <div className="hero-grid">
        <section className="hero" aria-label="Cobrado hoy">
          <div className="eyebrow">Cobrado hoy</div>
          <div className="big num">{ars(h.collected)}</div>
          <div className="sub"><span className="pill-d">{h.count} {h.count === 1 ? "venta" : "ventas"}</span>{h.count ? `ticket promedio ${ars(h.collected / h.count)}` : "todavía sin ventas"}</div>
        </section>
        {h.refundedToday !== null && <div className="kpi"><div className="eyebrow">Devuelto hoy</div><div className="mid num">{ars(h.refundedToday)}</div></div>}
        <div className="kpi"><div className="eyebrow">Para recibir</div><div className="mid" style={{ color: h.pending ? "var(--warn)" : "inherit" }}>{h.pending}</div><div className="muted small">devoluciones y cambios</div></div>
      </div>

      <div className="sale-grid" style={{ marginTop: 16 }}>
        <section className="glass panel">
          <h2>Cobrado por medio de pago</h2>
          {h.byMethod.length === 0 ? <p className="muted">Todavía no hay ventas hoy.</p> : (
            <ul className="rows">{h.byMethod.map(([m, v]) => <li key={m}><span>{m}</span><strong className="num">{ars(v)}</strong></li>)}</ul>
          )}
          {h.pending > 0 && <p style={{ marginBottom: 0 }}><Link href="/cambios">Hay {h.pending} {h.pending === 1 ? "prenda" : "prendas"} para recibir y revisar →</Link></p>}
        </section>

        <section className="glass panel">
          <h2>Stock que pide atención</h2>
          {h.out === 0 && h.lowTotal === 0 ? <p className="muted">Todo en orden: no hay prendas agotadas ni con stock bajo.</p> : (
            <>
              <ul className="rows">
                {h.outList.map((r) => <li key={r.id}><span>{r.name} · {r.size}<span className="sub">{r.sku}</span></span><span className="tag bad">Agotado</span></li>)}
                {h.low.map((r) => <li key={r.id}><span>{r.name} · {r.size}<span className="sub">{r.sku}</span></span><span className="tag warn">Quedan {r.stock}</span></li>)}
              </ul>
              <p className="muted small" style={{ marginBottom: 0 }}>{h.out} agotadas y {h.lowTotal} con stock bajo en total. <Link href="/stock">Ver todo →</Link></p>
            </>
          )}
        </section>
      </div>
    </>
  );
}
