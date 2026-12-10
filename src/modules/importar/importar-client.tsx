"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { confirmImport, previewImport, type ImportResult, type PreviewResult } from "./actions";

type Ok = Extract<PreviewResult, { ok: true }>;

export function ImportarClient() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [prev, setPrev] = useState<Ok | null>(null);
  const [hexes, setHexes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [done, setDone] = useState<Extract<ImportResult, { ok: true }>["created"] | null>(null);
  const [pending, start] = useTransition();

  const form = (extra?: Record<string, string>) => {
    const f = new FormData(); f.set("file", file!); for (const [k, v] of Object.entries(extra ?? {})) f.set(k, v); return f;
  };
  const review = () => start(async () => {
    setError(""); setDone(null);
    const r = await previewImport(form());
    if (!r.ok) { setPrev(null); setError(r.error); return; }
    setPrev(r); setHexes(r.hexes);
  });
  const run = () => start(async () => {
    setError("");
    const r = await confirmImport(form({ hexes: JSON.stringify(hexes) }));
    if (!r.ok) { setError(r.error); return; }
    setDone(r.created); setPrev(null); setFile(null); if (input.current) input.current.value = "";
    router.refresh();
  });

  const plan = prev?.plan;
  const blocked = !!plan?.errors.length;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section className="glass panel">
        <h2>1. Elegí la planilla</h2>
        <p className="muted small" style={{ marginTop: -4 }}>Archivo Excel (.xlsx) con las pestañas Config, Productos, Accesorios y Sale. En Google Sheets: Archivo → Descargar → Microsoft Excel. No se guarda nada hasta que confirmes.</p>
        <div className="field-row" style={{ alignItems: "end" }}>
          <label className="field">Archivo<input ref={input} type="file" accept=".xlsx" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPrev(null); setDone(null); setError(""); }} /></label>
          <button className="btn primary" style={{ flex: "none" }} disabled={!file || pending} onClick={review}>{pending && !prev ? "Leyendo…" : "Revisar planilla"}</button>
        </div>
        <p className="err" role="alert" style={{ marginTop: 10 }}>{error}</p>
      </section>

      {done && (
        <section className="glass panel" role="status">
          <h2>Importación lista</h2>
          <p style={{ margin: 0 }}>Se crearon <strong>{done.products}</strong> productos con <strong>{done.variants}</strong> variantes y <strong>{done.units}</strong> unidades de stock inicial.{done.skipped > 0 && <> Se saltearon {done.skipped} variantes que ya existían.</>}</p>
        </section>
      )}

      {plan && prev && (
        <>
          <section className="glass panel">
            <h2>2. Lo que se va a cargar</h2>
            <div className="kpis">
              {[["Productos", plan.counts.products], ["Variantes", plan.counts.variants], ["Unidades en stock", plan.counts.units], ["Piezas de Sale", plan.counts.sale], ["Colores", plan.colors.length]].map(([k, v]) => (
                <div key={k} className="kpi"><div className="eyebrow">{k}</div><div className="mid">{v}</div></div>
              ))}
            </div>
            {prev.existing.skus > 0 && <p className="small" style={{ marginBottom: 0 }}>{prev.existing.skus} variantes ya existen en el sistema y se van a saltear.</p>}
            <p className="muted small" style={{ marginBottom: 0 }}>Los costos quedan vacíos: los productos aparecen como «sin costo» hasta que los cargues. Sale se importa sin recargo y sin enviarse a la web.</p>
          </section>

          {plan.errors.length > 0 && (
            <section className="glass panel"><h2 style={{ color: "var(--bad)" }}>Hay que corregir {plan.errors.length} {plan.errors.length === 1 ? "cosa" : "cosas"} en la planilla</h2>
              <ul className="list">{plan.errors.map((e) => <li key={e}>{e}</li>)}</ul></section>
          )}
          {plan.warnings.length > 0 && (
            <section className="glass panel"><h2>Avisos ({plan.warnings.length})</h2><p className="muted small" style={{ marginTop: -4 }}>No frenan la importación.</p>
              <ul className="list">{plan.warnings.map((e) => <li key={e}>{e}</li>)}</ul></section>
          )}

          <section className="glass panel">
            <h2>Colores y su muestra</h2>
            <p className="muted small" style={{ marginTop: -4 }}>«Butter» y «butter» son el mismo color; «Butter yellow» es otro. Elegí la muestra de cada uno (la web la necesita). Dejé una sugerencia por el nombre.</p>
            <div className="colors">
              {plan.colors.map((c) => (
                <label key={c.key} className="colorrow"><input type="color" value={hexes[c.key] ?? "#cccccc"} onChange={(e) => setHexes({ ...hexes, [c.key]: e.target.value })} aria-label={`Muestra de ${c.name}`} />{c.name}</label>
              ))}
            </div>
          </section>

          <section className="glass panel">
            <h2>Productos agrupados</h2>
            <p className="muted small" style={{ marginTop: -4 }}>Mismo nombre exacto = mismo producto con otra variante. Se muestran los primeros 25.</p>
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Producto</th><th>Categoría</th><th className="r">Precio ef./transf.</th><th>Variantes (talle · color · stock)</th></tr></thead><tbody>
              {plan.products.slice(0, 25).map((p) => (
                <tr key={p.category + p.name}><td><strong>{p.name}</strong></td><td>{p.parent ? `${p.parent} › ${p.category}` : p.category}</td>
                  <td className="r">$ {p.cashPrice.toLocaleString("es-AR")}</td>
                  <td className="small">{p.variants.map((v) => `${v.size}${v.color ? ` · ${v.color}` : ""} · ${v.stock}`).join("  |  ")}</td></tr>
              ))}</tbody></table></div>
          </section>

          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <button className="btn primary" disabled={pending || blocked} onClick={run}>{pending ? "Importando…" : `Importar ${plan.counts.variants} variantes`}</button>
            {blocked && <span className="err">Corregí la planilla y volvé a subirla.</span>}
          </div>
        </>
      )}
    </div>
  );
}
