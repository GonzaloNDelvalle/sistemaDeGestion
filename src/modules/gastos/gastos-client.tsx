"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useUrlFilters } from "@/components/url-filters";
import { fmtAR } from "@/lib/dates";
import { ars } from "@/lib/money";
import { parseNum } from "@/lib/number";
import type { getGastos } from "./queries";
import { createExpense, voidExpense } from "./actions";

type Data = Awaited<ReturnType<typeof getGastos>>;
const today = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

export function GastosClient({ month, rows, categories, fixed, variable, total }: Data) {
  const router = useRouter(), f = useUrlFilters();
  const [catId, setCatId] = useState(""), [newCat, setNewCat] = useState(""), [date, setDate] = useState(today());
  const [amount, setAmount] = useState(""), [isFixed, setIsFixed] = useState(false), [desc, setDesc] = useState("");
  const [err, setErr] = useState(""), [pending, start] = useTransition();
  const save = () => start(async () => {
    const n = parseNum(amount);
    const r = await createExpense({ categoryId: catId || null, newCategory: catId ? null : newCat.trim() || null, date, amount: n ?? NaN, isFixed, description: desc.trim() || null });
    if (!r.ok) { setErr(r.error); return; }
    setErr(""); setAmount(""); setDesc(""); setNewCat(""); router.refresh();
  });
  const del = (id: string) => { if (confirm("¿Anular este gasto? Deja de contar en las ganancias.")) start(async () => { const r = await voidExpense(id); if (!r.ok) setErr(r.error); else router.refresh(); }); };
  return (
    <>
      <div className="kpis">
        <div className="kpi"><div className="eyebrow">Total del mes</div><div className="mid">{ars(total)}</div></div>
        <div className="kpi"><div className="eyebrow">Fijos</div><div className="mid">{ars(fixed)}</div></div>
        <div className="kpi"><div className="eyebrow">Variables</div><div className="mid">{ars(variable)}</div></div>
      </div>
      <section className="glass panel" style={{ marginBottom: 14 }} aria-busy={pending}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Cargar un gasto</h2>
        <div className="field-row">
          <label className="field">Categoría<select value={catId} onChange={(e) => setCatId(e.target.value)}><option value="">Nueva categoría…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          {!catId && <label className="field">Nombre de la categoría<input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Ej.: Alquiler" maxLength={60} /></label>}
          <label className="field">Fecha<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="field">Monto<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="$" /></label>
        </div>
        <div className="field-row" style={{ marginTop: 10, alignItems: "end" }}>
          <label className="field" style={{ flex: 3 }}>Detalle (opcional)<input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={200} /></label>
          <label className="check" style={{ flex: "none" }}><input type="checkbox" checked={isFixed} onChange={(e) => setIsFixed(e.target.checked)} /> Gasto fijo (se repite todos los meses)</label>
          <button className="btn primary" style={{ flex: "none" }} disabled={pending} onClick={save}>Guardar gasto</button>
        </div>
        <p className="err" role="alert" style={{ marginBottom: 0 }}>{err}</p>
      </section>
      <section className="glass panel">
        <div className="filters"><label className="field" style={{ maxWidth: 220 }}>Mes<input type="month" value={month} onChange={(e) => f.set({ mes: e.target.value || null })} /></label></div>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Fecha</th><th>Categoría</th><th>Detalle</th><th>Tipo</th><th className="r">Monto</th><th /></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r.id}><td>{fmtAR(r.date).slice(0, 10)}</td><td>{r.category}</td><td className="small">{r.description ?? ""}</td><td>{r.isFixed ? "Fijo" : "Variable"}</td><td className="r">{ars(r.amount)}</td>
              <td><button className="btn sm" disabled={pending} onClick={() => del(r.id)}>Anular</button></td></tr>))}
          {rows.length === 0 && <tr><td colSpan={6} className="muted" style={{ textAlign: "center", padding: 30 }}>No hay gastos en este mes.</td></tr>}
        </tbody></table></div>
      </section>
    </>
  );
}
