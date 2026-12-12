"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Pager, SearchBox, useUrlFilters } from "@/components/url-filters";
import { fmtAR } from "@/lib/dates";
import { ars } from "@/lib/money";
import { parseNum } from "@/lib/number";
import { COMPRAS_PAGE, COSTOS_PAGE } from "@/lib/paging";
import type { CostRow, PurchaseRow } from "./queries";
import { cancelPurchase, createSupplier, registerPurchase, setCost } from "./actions";
import { useVariantSearch } from "@/modules/ventas/use-variant-search";

function Tabs() {
  const f = useUrlFilters();
  const v = f.get("vista") === "costos" ? "costos" : "compras";
  return (
    <div className="pills" role="tablist" style={{ marginBottom: 14 }}>
      <button className={`pill${v === "compras" ? " on" : ""}`} role="tab" aria-selected={v === "compras"} onClick={() => f.set({ vista: null, q: null, sin: null })}>Compras</button>
      <button className={`pill${v === "costos" ? " on" : ""}`} role="tab" aria-selected={v === "costos"} onClick={() => f.set({ vista: "costos", q: null })}>Cargar costos</button>
    </div>
  );
}

const today = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

export function ComprasClient({ rows, suppliers, total, page, pages }: { rows: PurchaseRow[]; suppliers: { id: string; name: string }[]; total: number; page: number; pages: number }) {
  const [open, setOpen] = useState(false), [detail, setDetail] = useState<PurchaseRow | null>(null);
  return (
    <>
      <Tabs />
      <section className="glass panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span className="muted small">{total} {total === 1 ? "compra" : "compras"}</span>
          <button className="btn primary" onClick={() => setOpen(true)}>Nueva compra</button>
        </div>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Fecha</th><th>Proveedor</th><th className="r">Unidades</th><th className="r">Total</th><th>Estado</th><th /></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{fmtAR(r.date).slice(0, 10)}</td><td>{r.supplier ?? <span className="muted">—</span>}</td><td className="r">{r.units}</td><td className="r">{ars(r.total)}</td>
              <td>{r.status === "CANCELLED" ? <span className="tag bad">Anulada</span> : <span className="tag ok">Recibida</span>}</td>
              <td><button className="btn sm" onClick={() => setDetail(r)}>Ver</button></td>
            </tr>))}
          {rows.length === 0 && <tr><td colSpan={6} className="muted" style={{ textAlign: "center", padding: 30 }}>Todavía no registraste compras. Cuando recibas mercadería, cargala acá y el costo se actualiza solo.</td></tr>}
        </tbody></table></div>
        <Pager page={page} pages={pages} total={total} size={COMPRAS_PAGE} />
      </section>
      {open && <NewPurchase suppliers={suppliers} onClose={() => setOpen(false)} />}
      {detail && <Detail p={detail} onClose={() => setDetail(null)} />}
    </>
  );
}

function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return { ref, onClose };
}

function Detail({ p, onClose }: { p: PurchaseRow; onClose: () => void }) {
  const router = useRouter(), d = useDialog(onClose);
  const [why, setWhy] = useState(""), [err, setErr] = useState(""), [asking, setAsking] = useState(false), [pending, start] = useTransition();
  const cancel = () => start(async () => { const r = await cancelPurchase(p.id, why); if (!r.ok) { setErr(r.error); return; } router.refresh(); onClose(); });
  return (
    <dialog ref={d.ref} className="glass-dlg" onClose={onClose} style={{ width: "min(640px, 96vw)" }}>
      <h2 style={{ marginTop: 0 }}>Compra del {fmtAR(p.date).slice(0, 10)}</h2>
      <p className="muted small" style={{ marginTop: -6 }}>{p.supplier ?? "Sin proveedor"}{p.notes ? ` · ${p.notes}` : ""}</p>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Producto</th><th className="r">Cant.</th><th className="r">Costo</th><th className="r">Con gastos</th></tr></thead><tbody>
        {p.lines.map((l, i) => <tr key={i}><td>{l.product}<br /><span className="muted small">{l.size} · {l.color ?? "sin color"}</span></td><td className="r">{l.qty}</td><td className="r">{ars(l.unitCost)}</td><td className="r">{ars(l.landed)}</td></tr>)}
      </tbody></table></div>
      <p className="small">Gastos adicionales: <b>{ars(p.extra)}</b> · Total: <b>{ars(p.total)}</b></p>
      {p.status === "CANCELLED" && <p className="err">Anulada: {p.cancelReason}</p>}
      {p.status === "RECEIVED" && asking && (
        <div style={{ display: "grid", gap: 8 }}>
          <label className="field">Motivo de la anulación<input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={200} /></label>
          <p className="muted small" style={{ margin: 0 }}>Se saca el stock que sumó y el costo vuelve al de antes. Si ya vendiste parte de esa mercadería, no se puede anular.</p>
        </div>)}
      <p className="err" role="alert">{err}</p>
      <div style={{ marginTop: 10, display: "flex", gap: 10, justifyContent: "flex-end" }}>
        {p.status === "RECEIVED" && !asking && <button className="btn" onClick={() => setAsking(true)}>Anular compra</button>}
        {asking && <button className="btn primary" disabled={pending || !why.trim()} onClick={cancel}>{pending ? "Anulando…" : "Confirmar anulación"}</button>}
        <button className="btn" onClick={() => d.ref.current?.close()}>Cerrar</button>
      </div>
    </dialog>
  );
}

type Line = { variantId: string; label: string; qty: string; cost: string };

function NewPurchase({ suppliers, onClose }: { suppliers: { id: string; name: string }[]; onClose: () => void }) {
  const router = useRouter(), d = useDialog(onClose);
  const [sups, setSups] = useState(suppliers), [supplierId, setSupplierId] = useState(""), [newSup, setNewSup] = useState("");
  const [date, setDate] = useState(today()), [extra, setExtra] = useState("0"), [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([]), [err, setErr] = useState(""), [pending, start] = useTransition();
  const [reqId] = useState(() => crypto.randomUUID());
  const s = useVariantSearch([], false);
  const num = (v: string) => parseNum(v) ?? 0;
  const value = lines.reduce((a, l) => a + num(l.qty) * num(l.cost), 0), extraN = num(extra);
  const add = (v: { id: string; name: string; size: string; color: string | null; sku: string }) => {
    if (lines.some((l) => l.variantId === v.id)) return;
    setLines([...lines, { variantId: v.id, label: `${v.name} · ${v.size} · ${v.color ?? "sin color"}`, qty: "1", cost: "" }]); s.setQ("");
  };
  const upd = (i: number, patch: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  async function addSupplier() {
    const r = await createSupplier(newSup); if (!r.ok) { setErr(r.error); return; }
    setSups([...sups, { id: r.id, name: r.name }]); setSupplierId(r.id); setNewSup(""); setErr("");
  }
  const save = () => start(async () => {
    const r = await registerPurchase({ requestId: reqId, supplierId: supplierId || null, date, extraCosts: num(extra), notes: notes.trim() || null,
      lines: lines.map((l) => ({ variantId: l.variantId, quantity: Math.trunc(num(l.qty)), unitCost: num(l.cost) })) });
    if (!r.ok) { setErr(r.error); return; }
    router.refresh(); onClose();
  });
  return (
    <dialog ref={d.ref} className="glass-dlg" onClose={onClose} style={{ width: "min(760px, 96vw)" }}>
      <h2 style={{ marginTop: 0 }}>Nueva compra</h2>
      <div className="field-row">
        <label className="field">Proveedor<select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}><option value="">Sin proveedor</option>{sups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="field">Agregar proveedor<span style={{ display: "flex", gap: 6 }}><input value={newSup} onChange={(e) => setNewSup(e.target.value)} placeholder="Nombre" /><button className="btn" type="button" disabled={!newSup.trim()} onClick={addSupplier}>Crear</button></span></label>
        <label className="field">Fecha<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </div>
      <label className="field" style={{ marginTop: 10 }}>Agregar productos<input value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder="Buscá por nombre, SKU, talle o color" /></label>
      {s.q.trim() && (
        <div className="glass" style={{ maxHeight: 180, overflowY: "auto", padding: 6, marginTop: 6 }}>
          {s.hits.length === 0 && <p className="muted small" style={{ margin: 8 }}>{s.loading ? "Buscando…" : "Sin resultados"}</p>}
          {s.hits.map((v) => <button key={v.id} type="button" className="btn sm" style={{ display: "block", width: "100%", textAlign: "left", marginBottom: 4 }} onClick={() => add(v)}>{v.name} · {v.size} · {v.color ?? "sin color"} <span className="muted small">({v.sku}) · stock {v.stock}</span></button>)}
        </div>)}
      {lines.length > 0 && (
        <div className="tbl-wrap" style={{ marginTop: 10 }}><table className="tbl"><thead><tr><th>Producto</th><th className="r">Cantidad</th><th className="r">Costo unitario</th><th /></tr></thead><tbody>
          {lines.map((l, i) => (
            <tr key={l.variantId}><td>{l.label}</td>
              <td className="r"><input className="cell" inputMode="numeric" aria-label="Cantidad" value={l.qty} onChange={(e) => upd(i, { qty: e.target.value })} /></td>
              <td className="r"><input className="cell" inputMode="decimal" aria-label="Costo unitario" value={l.cost} onChange={(e) => upd(i, { cost: e.target.value })} placeholder="$" /></td>
              <td><button className="btn sm" type="button" onClick={() => setLines(lines.filter((_, j) => j !== i))}>Quitar</button></td></tr>))}
        </tbody></table></div>)}
      <div className="field-row" style={{ marginTop: 10 }}>
        <label className="field">Envío y otros gastos de la compra<input inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} /></label>
        <label className="field">Notas<input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} /></label>
      </div>
      <p className="small">Mercadería: <b>{ars(value)}</b> · Gastos: <b>{ars(extraN)}</b> · Total: <b>{ars(value + extraN)}</b>. Los gastos se reparten entre los productos según su valor.</p>
      <p className="err" role="alert">{err}</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button className="btn" onClick={() => d.ref.current?.close()}>Cancelar</button>
        <button className="btn primary" disabled={pending || lines.length === 0} onClick={save}>{pending ? "Guardando…" : "Registrar compra"}</button>
      </div>
    </dialog>
  );
}

export function CostosClient({ rows, total, page, pages, all, withCost }: { rows: CostRow[]; total: number; page: number; pages: number; all: number; withCost: number }) {
  const f = useUrlFilters();
  return (
    <>
      <Tabs />
      <div className="kpis">
        <div className="kpi"><div className="eyebrow">Con costo</div><div className="mid">{withCost} de {all}</div><div className="muted small">Sin costo no hay ganancia en esas ventas</div></div>
      </div>
      <section className="glass panel">
        <div className="filters">
          <SearchBox placeholder="Nombre, SKU, color o talle" />
          <label className="check"><input type="checkbox" checked={f.get("sin") === "1"} onChange={(e) => f.set({ sin: e.target.checked ? "1" : null })} /> Solo sin costo</label>
        </div>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Producto</th><th>Talle / color</th><th className="r">Stock</th><th className="r">Costo actual</th><th>Cargar costo</th></tr></thead><tbody>
          {rows.map((r) => <CostLine key={r.id + (r.avg ?? "")} r={r} />)}
          {rows.length === 0 && <tr><td colSpan={5} className="muted" style={{ textAlign: "center", padding: 30 }}>Ninguna variante coincide.</td></tr>}
        </tbody></table></div>
        <Pager page={page} pages={pages} total={total} size={COSTOS_PAGE} />
      </section>
    </>
  );
}

function CostLine({ r }: { r: CostRow }) {
  const router = useRouter();
  const [v, setV] = useState(""), [whole, setWhole] = useState(false), [msg, setMsg] = useState(""), [pending, start] = useTransition();
  const save = () => start(async () => {
    const n = parseNum(v);
    if (n == null) { setMsg("Poné un número"); return; }
    const res = await setCost({ variantId: r.id, cost: n, wholeProduct: whole });
    if (!res.ok) { setMsg(res.error); return; }
    setMsg("Guardado"); setV(""); router.refresh();
  });
  return (
    <tr>
      <td><strong>{r.product}</strong><br /><span className="muted small">{r.sku}</span></td><td>{r.size} · {r.color ?? "—"}</td><td className="r">{r.stock}</td>
      <td className="r">{r.avg == null ? <span className="tag warn">Sin costo</span> : ars(r.avg)}</td>
      <td style={{ whiteSpace: "nowrap" }}>
        <input className="cell" inputMode="decimal" aria-label={`Costo de ${r.product} ${r.size}`} value={v} onChange={(e) => { setV(e.target.value); setMsg(""); }} placeholder="$" />{" "}
        <label className="check small" title="Aplica el mismo costo a todos los talles y colores de este producto"><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> todo el producto</label>{" "}
        <button className="btn sm" disabled={pending || !v.trim()} onClick={save}>Guardar</button> <span className="muted small" role="status">{msg}</span>
      </td>
    </tr>
  );
}
