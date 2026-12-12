import Link from "next/link";
import { Suspense } from "react";
import { fmtAR } from "@/lib/dates";
import { ars } from "@/lib/money";
import { requireUser } from "@/lib/session";
import { getMobileHome } from "@/modules/movil/queries";
import { Icon } from "@/modules/movil/ui";

export default function MobileHome() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const user = await requireUser();
  const d = await getMobileHome(user.role);
  const h = d.home, owner = user.role === "OWNER";
  const hour = (new Date().getUTCHours() + 21) % 24;
  const hello = hour < 6 ? "Buenas noches" : hour < 13 ? "Buen día" : hour < 20 ? "Buenas tardes" : "Buenas noches";
  const reponer = [...h.outList.map((r) => ({ ...r, out: true })), ...h.low.map((r) => ({ ...r, out: false }))].slice(0, 5);
  return (
    <main className="mx-main">
      <h1>{hello}, {user.name.split(" ")[0]}</h1>

      <section className="mx-hero" aria-label="Cobrado hoy">
        <div className="eyebrow">Cobrado hoy</div>
        <div className="big num">{ars(h.collected)}</div>
        <div className="sub">
          {d.delta != null && <span className="pill-d">{d.delta >= 0 ? "▲" : "▼"} {Math.abs(d.delta)}% vs ayer</span>}
          {h.count} {h.count === 1 ? "venta" : "ventas"}
        </div>
      </section>

      <div className="mx-acts">
        <Link className="mx-act main" href="/m/venta"><Icon name="bag" size={24} />Nueva venta</Link>
        <Link className="mx-act" href="/m/stock"><Icon name="box" size={24} />Stock</Link>
        {owner && <Link className="mx-act" href="/m/calcular"><Icon name="calc" size={24} />Calcular</Link>}
      </div>

      <div className="mx-kpis">
        {owner && d.profit && <div className="mx-card sm mx-kpi"><div className="l">Ganancia hoy</div><div className="v num">{ars(d.profit.value)}</div><div className="muted small">{d.profit.coverage == null ? "sin ventas" : `${d.profit.coverage}% con costo`}</div></div>}
        <div className="mx-card sm mx-kpi"><div className="l">Ticket promedio</div><div className="v num">{h.count ? ars(h.collected / h.count) : "—"}</div><div className="muted small">por venta</div></div>
        {h.pending > 0 && <div className="mx-card sm mx-kpi"><div className="l">Para recibir</div><div className="v num">{h.pending}</div><div className="muted small">devoluciones</div></div>}
      </div>

      <section className="mx-card">
        <h2>Para reponer</h2>
        {reponer.length === 0 ? <p className="mx-empty" style={{ padding: 8 }}>Todo con stock. 🎉</p> : (
          <ul className="mx-list">
            {reponer.map((r) => (
              <li key={r.id}><span><strong>{r.name}</strong><span className="sub">{r.size} · quedan {r.stock}</span></span><span className={`mx-tag ${r.out ? "bad" : "warn"}`}>{r.out ? "Agotado" : "Poco"}</span></li>
            ))}
          </ul>
        )}
        {(h.out + h.lowTotal) > reponer.length && <Link href="/m/stock?est=low" className="muted small" style={{ display: "block", marginTop: 8 }}>Ver todo el stock bajo →</Link>}
      </section>

      <section className="mx-card">
        <h2>Últimas ventas</h2>
        {d.last.length === 0 ? <p className="mx-empty" style={{ padding: 8 }}>Todavía no hay ventas.</p> : (
          <ul className="mx-list">
            {d.last.map((s) => (
              <li key={s.id}><span><strong>{s.number}</strong><span className="sub">{s.channel} · {fmtAR(s.at).slice(0, 11)}{fmtAR(s.at).slice(11)}</span></span><strong className="num">{ars(s.total)}</strong></li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
