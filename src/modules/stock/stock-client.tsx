"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ars } from "@/lib/money";
import type { StockRow } from "./queries";
import { adjustStock, loadHistory } from "./actions";

const EST = [["all", "Todo"], ["low", "Stock bajo"], ["out", "Agotado"]] as const;
const TYPE: Record<string, string> = { INITIAL: "Stock inicial", PURCHASE: "Compra", SALE: "Venta", RETURN: "Devolución", ADJUSTMENT: "Ajuste", SHRINKAGE: "Merma", SALE_VOID: "Venta anulada" };
const status = (r: StockRow): [string, string] => r.stock <= 0 ? ["Agotado", "bad"] : r.stock <= r.min ? ["Stock bajo", "warn"] : ["OK", "ok"];

export function StockClient({ rows, canEdit, canSeeCosts }: { rows: StockRow[]; canEdit: boolean; canSeeCosts: boolean }) {
  const [q, setQ] = useState(""), [cat, setCat] = useState("Todas"), [est, setEst] = useState<(typeof EST)[number][0]>("all");
  const [adj, setAdj] = useState<StockRow | null>(null), [hist, setHist] = useState<StockRow | null>(null);
  const cats = useMemo(() => ["Todas", ...new Set(rows.map((r) => r.category))].sort((a, b) => (a === "Todas" ? -1 : b === "Todas" ? 1 : a.localeCompare(b, "es"))), [rows]);
  const shown = rows.filter((r) =>
    (cat === "Todas" || r.category === cat) &&
    (est === "all" || (est === "out" && r.stock <= 0) || (est === "low" && r.stock > 0 && r.stock <= r.min)) &&
    (!q || `${r.product} ${r.sku} ${r.color ?? ""} ${r.size}`.toLowerCase().includes(q.toLowerCase())));
  const units = rows.reduce((a, r) => a + r.stock, 0);
  const low = rows.filter((r) => r.stock > 0 && r.stock <= r.min).length, out = rows.filter((r) => r.stock <= 0).length;
  const withCost = rows.filter((r) => r.cost != null);
  const value = withCost.reduce((a, r) => a + r.stock * (r.cost ?? 0), 0);

  return (
    <>
      <div className="kpis">
        <div className="kpi"><div className="eyebrow">Unidades en stock</div><div className="mid">{units}</div></div>
        <div className="kpi"><div className="eyebrow">Bajo el mínimo</div><div className="mid" style={{ color: "var(--warn)" }}>{low}</div></div>
        <div className="kpi"><div className="eyebrow">Agotadas</div><div className="mid" style={{ color: "var(--bad)" }}>{out}</div></div>
        {canSeeCosts && <div className="kpi"><div className="eyebrow">Valor a costo</div><div className="mid">{ars(value)}</div><div className="muted small">{withCost.length} de {rows.length} con costo</div></div>}
      </div>
      <section className="glass panel">
        <div className="filters">
          <label className="field" style={{ flex: 2 }}>Buscar<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, SKU, color o talle" autoComplete="off" /></label>
          <label className="field">Categoría<select value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
          <div className="pills" role="group" aria-label="Estado">{EST.map(([k, l]) => <button key={k} className={`pill${est === k ? " on" : ""}`} onClick={() => setEst(k)}>{l}</button>)}</div>
        </div>
        <div className="tbl-wrap"><table className="tbl"><thead><tr>
          <th>Producto</th><th>Talle</th><th>Color</th><th>SKU</th><th className="r">Stock</th><th className="r">Mín.</th><th>Estado</th>{canSeeCosts && <th className="r">Costo</th>}<th /></tr></thead><tbody>
          {shown.map((r) => { const [t, c] = status(r); return (
            <tr key={r.id}>
              <td><strong>{r.product}</strong><br /><span className="muted small">{r.category}</span></td><td>{r.size}</td>
              <td>{r.hex && <span className="sw" style={{ background: r.hex }} />}{r.color ?? "—"}</td><td className="muted small">{r.sku}</td>
              <td className="r"><strong>{r.stock}</strong></td><td className="r">{r.min}</td><td><span className={`tag ${c}`}>{t}</span></td>
              {canSeeCosts && <td className="r">{r.cost == null ? <span className="tag warn">Sin costo</span> : ars(r.cost)}</td>}
              <td style={{ whiteSpace: "nowrap" }}>{canEdit && <button className="btn sm" onClick={() => setAdj(r)}>Ajustar</button>} <button className="btn sm" onClick={() => setHist(r)}>Historial</button></td>
            </tr>); })}
          {shown.length === 0 && <tr><td colSpan={9} className="muted" style={{ textAlign: "center", padding: 30 }}>{rows.length === 0 ? "Todavía no hay productos. Importalos desde Importar y exportar." : "Ninguna variante coincide con los filtros."}</td></tr>}
        </tbody></table></div>
      </section>
      {adj && <AdjustDialog row={adj} onClose={() => setAdj(null)} />}
      {hist && <HistoryDialog row={hist} onClose={() => setHist(null)} />}
    </>
  );
}

function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return { ref, onClose };
}

function AdjustDialog({ row, onClose }: { row: StockRow; onClose: () => void }) {
  const router = useRouter();
  const d = useDialog(onClose);
  const [kind, setKind] = useState<"COUNT" | "IN" | "SHRINKAGE">("COUNT");
  const [qty, setQty] = useState("0"), [reason, setReason] = useState(""), [min, setMin] = useState(String(row.min));
  const [err, setErr] = useState(""), [pending, start] = useTransition();
  const q = Number(qty.replace(",", ".")), valid = Number.isFinite(q);
  const delta = !valid ? 0 : kind === "COUNT" ? Math.trunc(q) : kind === "IN" ? Math.abs(Math.trunc(q)) : -Math.abs(Math.trunc(q));
  const after = row.stock + delta;
  const save = () => start(async () => {
    const r = await adjustStock({ variantId: row.id, kind, qty: Number(qty.replace(",", ".")), reason, minStock: Number(min) });
    if (!r.ok) { setErr(r.error); return; }
    router.refresh(); onClose();
  });
  return (
    <dialog ref={d.ref} className="glass-dlg" onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>Ajustar stock</h2>
      <p className="muted small" style={{ marginTop: -6 }}>{row.product} · {row.size} · {row.color ?? "sin color"} · {row.sku}</p>
      <div style={{ display: "grid", gap: 12 }}>
        <label className="field">Tipo de movimiento<select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="COUNT">Ajuste por conteo (suma o resta)</option><option value="IN">Ingreso manual (+)</option><option value="SHRINKAGE">Merma (−)</option></select></label>
        <label className="field">Cantidad<input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
        <label className="field">Motivo (obligatorio)<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: conteo del sábado, prenda dañada" maxLength={200} /></label>
        <label className="field">Stock mínimo de esta variante<input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} /></label>
        <p className="small" style={{ margin: 0 }}>El stock pasa de <b>{row.stock}</b> a <b style={{ color: after < 0 ? "var(--bad)" : "inherit" }}>{valid ? after : "—"}</b>.</p>
        <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>
      </div>
      <div style={{ marginTop: 16, display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button className="btn" onClick={() => d.ref.current?.close()}>Cancelar</button>
        <button className="btn primary" disabled={pending || !valid || after < 0} onClick={save}>{pending ? "Guardando…" : "Guardar"}</button>
      </div>
    </dialog>
  );
}

function HistoryDialog({ row, onClose }: { row: StockRow; onClose: () => void }) {
  const d = useDialog(onClose);
  const [items, setItems] = useState<Awaited<ReturnType<typeof loadHistory>> | null>(null);
  useEffect(() => { loadHistory(row.id).then(setItems); }, [row.id]);
  return (
    <dialog ref={d.ref} className="glass-dlg" onClose={onClose} style={{ width: "min(560px, 96vw)" }}>
      <h2 style={{ marginTop: 0 }}>Historial</h2>
      <p className="muted small" style={{ marginTop: -6 }}>{row.product} · {row.size} · {row.color ?? "sin color"} · {row.sku}</p>
      {!items ? <p className="muted">Cargando…</p> : items.length === 0 ? <p className="muted">Sin movimientos.</p> : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Fecha</th><th>Tipo</th><th className="r">Cambio</th><th className="r">Queda</th><th>Motivo</th></tr></thead><tbody>
          {items.map((m) => <tr key={m.id}><td className="small">{new Date(m.at).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}</td><td>{TYPE[m.type] ?? m.type}</td>
            <td className="r"><strong style={{ color: m.delta < 0 ? "var(--bad)" : "var(--ok)" }}>{m.delta > 0 ? "+" : ""}{m.delta}</strong></td><td className="r">{m.after}</td><td className="small">{m.note ?? ""}</td></tr>)}
        </tbody></table></div>)}
      <div style={{ marginTop: 14, textAlign: "right" }}><button className="btn" onClick={() => d.ref.current?.close()}>Cerrar</button></div>
    </dialog>
  );
}
