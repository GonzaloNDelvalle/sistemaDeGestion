"use client";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import { fmtAR } from "@/lib/dates";
import { ars } from "@/lib/money";
import { listSales, voidSale, type SaleRow } from "./historial-actions";

const RANGES = [[1, "Hoy"], [7, "7 días"], [30, "30 días"], [365, "Último año"]] as const;
const when = fmtAR;

export function HistorialClient({ initial, channels, isOwner }: { initial: SaleRow[]; channels: { id: string; name: string }[]; isOwner: boolean }) {
  const [rows, setRows] = useState(initial);
  const [days, setDays] = useState<number>(1), [channelId, setChannelId] = useState(""), [q, setQ] = useState(""), [voided, setVoided] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [toVoid, setToVoid] = useState<SaleRow | null>(null);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const first = useRef(true);

  const load = (over?: Partial<{ days: number; channelId: string; q: string; voided: boolean }>) => start(async () => {
    const f = { days, channelId, q, voided, ...over };
    setRows(await listSales({ days: f.days, channelId: f.channelId || null, q: f.q, includeVoided: f.voided }));
  });
  // Si se llega con el filtro "Hoy" vacío, el listado ya vino del servidor; cualquier cambio de filtro recarga
  useEffect(() => { if (first.current) { first.current = false; return; } load(); }, [days, channelId, voided]); // eslint-disable-line react-hooks/exhaustive-deps

  const ok = rows.filter((r) => r.status === "CONFIRMED");
  const total = ok.reduce((a, r) => a + r.total, 0);
  const byMethod = new Map<string, number>();
  for (const r of ok) for (const p of r.pay) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amount);

  return (
    <>
      <section className="glass panel" style={{ marginBottom: 16 }}>
        <div className="pills" role="group" aria-label="Período" style={{ marginBottom: 12 }}>
          {RANGES.map(([d, l]) => <button key={d} className={`pill${days === d ? " on" : ""}`} aria-pressed={days === d} onClick={() => setDays(d)}>{l}</button>)}
        </div>
        <form className="field-row" style={{ alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); load(); }}>
          <label className="field">Número o clienta<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej.: L-0012 o María" maxLength={60} /></label>
          <label className="field">Canal<select value={channelId} onChange={(e) => setChannelId(e.target.value)}><option value="">Todos</option>{channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="field" style={{ flex: "none", flexDirection: "row", alignItems: "center", gap: 8 }}><input type="checkbox" checked={voided} onChange={(e) => setVoided(e.target.checked)} /> Mostrar anuladas</label>
          <button className="btn" style={{ flex: "none" }} disabled={pending}>Buscar</button>
        </form>
      </section>

      <div className="kpis" style={{ marginBottom: 16 }}>
        <div className="kpi"><div className="eyebrow">Ventas</div><div className="mid">{ok.length}</div></div>
        <div className="kpi"><div className="eyebrow">Total cobrado</div><div className="mid num">{ars(total)}</div></div>
        {[...byMethod].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m, v]) => <div className="kpi" key={m}><div className="eyebrow">{m}</div><div className="mid num">{ars(v)}</div></div>)}
      </div>

      <section className="glass panel" aria-busy={pending}>
        {msg && <p className="okmsg" role="status">{msg}</p>}
        {rows.length === 0 ? <p className="muted">No hay ventas en este período.</p> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Número</th><th>Fecha</th><th>Canal</th><th>Clienta</th><th>Cobro</th><th className="r">Total</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <Fragment key={r.id}>
                  <tr style={r.status === "VOIDED" ? { opacity: 0.55 } : undefined}>
                    <td><strong>{r.number}</strong>{r.status === "VOIDED" && <> <span className="tag bad">Anulada</span></>}{r.isExchange && <> <span className="tag">Cambio</span></>}{r.hasReturns && <> <span className="tag warn">Con devolución</span></>}</td>
                    <td className="small">{when(r.at)}</td><td>{r.channel}</td><td>{r.customer ?? <span className="muted">—</span>}</td>
                    <td className="small">{r.pay.map((p) => p.method).join(" + ")}</td>
                    <td className="r num">{ars(r.total)}</td>
                    <td className="r"><button className="btn sm" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "Ocultar" : "Ver"}</button></td>
                  </tr>
                  {open === r.id && (
                    <tr><td colSpan={7} style={{ background: "rgba(255,255,255,.45)" }}>
                      <ul className="list" style={{ margin: "4px 0" }}>
                        {r.lines.map((l, i) => <li key={i}>{l.qty}× {l.name} · {l.size}{l.color ? ` · ${l.color}` : ""} — {ars(l.total)}</li>)}
                      </ul>
                      <p className="small muted" style={{ margin: "4px 0" }}>
                        Vendió {r.seller}. {r.discountPercent > 0 && <>Descuento {r.discountPercent}% ({r.discountReason}). </>}{r.notes && <>Nota: {r.notes}. </>}
                        {r.pay.map((p) => `${p.method} ${ars(p.amount)}`).join(" · ")}
                      </p>
                      {r.status === "VOIDED" && <p className="err small" style={{ margin: "4px 0" }}>Anulada{r.voidedAt ? ` el ${when(r.voidedAt)}` : ""}: {r.voidReason}</p>}
                      {isOwner && r.status === "CONFIRMED" && !r.historical && <button className="btn sm" onClick={() => { setMsg(""); setToVoid(r); }}>Anular venta</button>}
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table></div>
        )}
        {rows.length >= 150 && <p className="muted small" style={{ marginBottom: 0 }}>Se muestran las 150 más recientes. Acotá el período o buscá por número.</p>}
      </section>

      {toVoid && <VoidDialog sale={toVoid} onClose={() => setToVoid(null)} onDone={(n) => { setToVoid(null); setMsg(`Venta ${n} anulada: el stock volvió y quedó registrado.`); load(); }} />}
    </>
  );
}

function VoidDialog({ sale, onClose, onDone }: { sale: SaleRow; onClose: () => void; onDone: (n: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const [reason, setReason] = useState(""), [err, setErr] = useState(""), [pending, start] = useTransition();
  const go = () => start(async () => { const r = await voidSale({ saleId: sale.id, reason }); if (!r.ok) setErr(r.error); else onDone(r.number); });
  return (
    <dialog ref={ref} className="glass-dlg" onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>Anular {sale.number}</h2>
      <p className="muted small">Se devuelve al stock todo lo vendido ({sale.lines.reduce((a, l) => a + l.qty, 0)} unidades) y, si se pagó con saldo a favor, vuelve a la clienta. La venta queda en el listado como anulada. Esto no se puede deshacer.</p>
      <label className="field">Motivo (obligatorio)<input value={reason} onChange={(e) => { setReason(e.target.value); setErr(""); }} maxLength={160} autoFocus placeholder="Ej.: se cargó el talle equivocado" /></label>
      <p className="err" role="alert" style={{ minHeight: 20 }}>{err}</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button className="btn" onClick={() => ref.current?.close()}>Cancelar</button>
        <button className="btn primary" disabled={pending || reason.trim().length < 3} onClick={go}>{pending ? "Anulando…" : "Anular venta"}</button>
      </div>
    </dialog>
  );
}
