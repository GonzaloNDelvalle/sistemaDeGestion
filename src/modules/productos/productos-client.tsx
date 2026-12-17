"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Pager, SearchBox, useUrlFilters } from "@/components/url-filters";
import { ars, cashDiscountFromSurcharge, fmtPercent, listPrice } from "@/lib/money";
import { PRODUCT_PAGE } from "@/lib/paging";
import { parseNum } from "@/lib/number";
import type { ProductRow } from "./queries";
import { saveProduct } from "./actions";

type Props = {
  rows: ProductRow[]; total: number; page: number; pages: number; surcharge: number; rounding: number; defaultMin: number;
  options: { categories: { id: string; label: string }[]; sizes: { id: string; name: string }[]; colors: { id: string; name: string; hex: string }[] };
};

export function ProductosClient(props: Props) {
  const { rows, total, page, pages, surcharge, rounding, options } = props;
  const f = useUrlFilters();
  const cat = f.get("cat"), noCost = f.get("nocost") === "1", archived = f.get("arch") === "1";
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<ProductRow | "new" | null>(null);
  const shown = rows;
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const eff = (p: ProductRow, o: number | null) => (o ?? p.cashPrice) * (1 - p.discount / 100);

  return (
    <>
      <div className="top"><div><h1>Productos</h1><p className="muted">Cargás el precio efectivo / transferencia; el de lista se calcula para que el efectivo tenga {fmtPercent(cashDiscountFromSurcharge(surcharge))} de descuento.</p></div>
        <button className="btn primary" onClick={() => setEdit("new")}>+ Nuevo producto</button></div>
      <section className="glass panel">
        <div className="filters">
          <SearchBox placeholder="Nombre, SKU o color" />
          <label className="field">Categoría<select value={cat} onChange={(e) => f.set({ cat: e.target.value || null })}><option value="">Todas</option>{options.categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
          <div className="pills"><button className={`pill${noCost ? " on" : ""}`} aria-pressed={noCost} onClick={() => f.set({ nocost: noCost ? null : "1" })}>Sin costo</button><button className={`pill${archived ? " on" : ""}`} aria-pressed={archived} onClick={() => f.set({ arch: archived ? null : "1" })}>Archivados</button></div>
        </div>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th /><th>Producto</th><th className="r">Variantes</th><th className="r">Efec. / transf.</th><th className="r">Lista</th><th className="r">Stock</th><th>En la web</th><th /></tr></thead><tbody>
          {shown.map((p) => {
            const prices = p.variants.map((v) => eff(p, v.priceOverride)), min = Math.min(...prices), same = min === Math.max(...prices), isOpen = open.has(p.id);
            return [
              <tr key={p.id}>
                <td><button className="x" aria-expanded={isOpen} aria-label={`Ver variantes de ${p.name}`} onClick={() => toggle(p.id)}>{isOpen ? "▾" : "▸"}</button></td>
                <td><strong>{p.name}</strong><br /><span className="muted small">{p.category}</span></td><td className="r">{p.variants.length}</td>
                <td className="r">{ars(min)}{same ? "" : "+"}{p.discount > 0 && <><br /><span className="muted small"><s>{ars(p.cashPrice)}</s> −{p.discount}%</span></>}</td>
                <td className="r">{p.noSurcharge ? <span className="tag">Sin recargo</span> : ars(listPrice(min, surcharge, rounding))}</td>
                <td className="r"><strong>{p.variants.reduce((a, v) => a + v.stock, 0)}</strong></td>
                <td>{p.syncToWeb ? <span className="tag ok">Se envía</span> : <span className="tag">No se envía</span>}</td>
                <td className="r"><button className="btn sm" onClick={() => setEdit(p)}>Editar</button></td>
              </tr>,
              isOpen && <tr key={p.id + "v"}><td /><td colSpan={7} style={{ background: "rgba(255,255,255,.3)" }}><table className="tbl" style={{ margin: "4px 0" }}><thead><tr><th>Talle</th><th>Color</th><th>SKU</th><th className="r">Efec. / transf.</th><th className="r">Stock</th><th>Costo</th></tr></thead><tbody>
                {p.variants.map((v) => <tr key={v.id}><td>{v.size}</td><td>{v.hex && <span className="sw" style={{ background: v.hex }} />}{v.color ?? "—"}</td><td className="muted small">{v.sku}</td><td className="r">{ars(eff(p, v.priceOverride))}</td><td className="r">{v.stock}</td><td>{v.hasCost ? "Cargado" : <span className="tag warn">Sin costo</span>}</td></tr>)}
              </tbody></table></td></tr>,
            ];
          })}
          {shown.length === 0 && <tr><td colSpan={8} className="muted" style={{ textAlign: "center", padding: 30 }}>{total === 0 && !f.get("q") && !cat && !noCost && !archived ? "Todavía no hay productos. Podés importarlos desde Importar y exportar o crear uno nuevo." : "Ningún producto coincide con los filtros."}</td></tr>}
        </tbody></table></div>
        <Pager page={page} pages={pages} total={total} size={PRODUCT_PAGE} />
      </section>
      {edit && <ProductDialog key={edit === "new" ? "new" : edit.id} product={edit === "new" ? null : edit} {...props} onClose={() => setEdit(null)} />}
    </>
  );
}

type VarDraft = { id: string | null; sku: string | null; sizeId: string; colorId: string; price: string; stock: string; min: string };

function ProductDialog({ product, options, surcharge, rounding, defaultMin, onClose }: Props & { product: ProductRow | null; onClose: () => void }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const [f, setF] = useState({
    name: product?.name ?? "", categoryId: product?.categoryId ?? "", cash: product ? String(product.cashPrice) : "", discount: String(product?.discount ?? 0),
    noSurcharge: product?.noSurcharge ?? false, syncToWeb: product?.syncToWeb ?? true, archived: product?.archived ?? false, notes: product?.notes ?? "",
  });
  const [vars, setVars] = useState<VarDraft[]>(product ? product.variants.map((v) => ({ id: v.id, sku: v.sku, sizeId: v.sizeId, colorId: v.colorId ?? "", price: v.priceOverride ? String(v.priceOverride) : "", stock: String(v.stock), min: v.minStock == null ? "" : String(v.minStock) }))
    : [{ id: null, sku: null, sizeId: options.sizes[0]?.id ?? "", colorId: "", price: "", stock: "0", min: "" }]);
  const [err, setErr] = useState(""), [pending, start] = useTransition();
  const cash = parseNum(f.cash) ?? 0;
  const upd = (i: number, k: keyof VarDraft, v: string) => setVars(vars.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const save = () => start(async () => {
    const r = await saveProduct({
      id: product?.id ?? null, name: f.name, categoryId: f.categoryId, cashPrice: f.cash, discountPercentage: f.discount, noSurcharge: f.noSurcharge, syncToWeb: f.syncToWeb, archived: f.archived, notes: f.notes,
      variants: vars.map((v) => ({ id: v.id, sizeId: v.sizeId, colorId: v.colorId || null, priceOverride: v.price.trim() ? v.price : null, stock: Number(v.stock) || 0, minStock: v.min.trim() === "" ? null : Number(v.min) })),
    });
    if (!r.ok) { setErr(r.error); return; }
    router.refresh(); ref.current?.close();
  });
  const noWeb = (v: boolean) => setF({ ...f, noSurcharge: v, syncToWeb: v ? false : f.syncToWeb });

  return (
    <dialog ref={ref} className="glass-dlg" style={{ width: "min(780px, 96vw)" }} onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>{product ? "Editar producto" : "Nuevo producto"}</h2>
      <div className="set-grid">
        <label className="field">Nombre (como lo escribe la clienta)<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} /></label>
        <label className="field">Categoría<select value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}><option value="">Elegí…</option>{options.categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
        <label className="field">Precio efectivo / transferencia<input inputMode="decimal" value={f.cash} onChange={(e) => setF({ ...f, cash: e.target.value })} /></label>
        <p className="small" style={{ margin: 0, alignSelf: "center" }}>{f.noSurcharge ? "Precio único, sin recargo." : <>Precio de lista: <strong>{ars(listPrice(cash, surcharge, rounding))}</strong> (efectivo {fmtPercent(cashDiscountFromSurcharge(surcharge))} menos)</>}</p>
        <label className="field">Descuento (%)<input inputMode="decimal" value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></label>
        <label className="field">Detalles internos<input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={500} placeholder="Tela, corte…" /></label>
      </div>
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap", margin: "14px 0" }}>
        <label className="check"><input type="checkbox" checked={f.noSurcharge} onChange={(e) => noWeb(e.target.checked)} /> Prenda única (Sale): sin recargo y sin enviar a la web</label>
        <label className="check"><input type="checkbox" checked={f.syncToWeb} disabled={f.noSurcharge} onChange={(e) => setF({ ...f, syncToWeb: e.target.checked })} /> Enviar a la web</label>
        {product && <label className="check"><input type="checkbox" checked={f.archived} onChange={(e) => setF({ ...f, archived: e.target.checked })} /> Archivado (no se vende ni se muestra)</label>}
      </div>
      <h3 style={{ margin: "0 0 6px" }}>Variantes</h3>
      <p className="muted small" style={{ marginTop: 0 }}>El SKU se arma solo al crear la variante y después no cambia, aunque edites el nombre.</p>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Talle</th><th>Color</th><th>SKU</th><th>Precio propio</th><th>Stock inicial</th><th>Mín.</th><th /></tr></thead><tbody>
        {vars.map((v, i) => (
          <tr key={i}>
            <td><select value={v.sizeId} disabled={!!v.id} onChange={(e) => upd(i, "sizeId", e.target.value)} aria-label="Talle">{options.sizes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></td>
            <td><select value={v.colorId} disabled={!!v.id} onChange={(e) => upd(i, "colorId", e.target.value)} aria-label="Color"><option value="">Sin color</option>{options.colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></td>
            <td className="muted small">{v.sku ?? "se genera al guardar"}</td>
            <td><input className="cell" inputMode="decimal" value={v.price} onChange={(e) => upd(i, "price", e.target.value)} placeholder="igual" aria-label="Precio propio" /></td>
            <td>{v.id ? <span title="Para cambiar el stock usá Ajustar en Stock">{v.stock}</span> : <input className="cell" inputMode="numeric" value={v.stock} onChange={(e) => upd(i, "stock", e.target.value)} aria-label="Stock inicial" />}</td>
            <td><input className="cell" inputMode="numeric" value={v.min} onChange={(e) => upd(i, "min", e.target.value)} placeholder={String(defaultMin)} aria-label="Stock mínimo" /></td>
            <td>{!v.id && vars.length > 1 && <button className="x" aria-label="Quitar variante" onClick={() => setVars(vars.filter((_, j) => j !== i))}>✕</button>}</td>
          </tr>))}
      </tbody></table></div>
      <button className="btn sm" style={{ marginTop: 8 }} onClick={() => setVars([...vars, { id: null, sku: null, sizeId: options.sizes[0]?.id ?? "", colorId: "", price: "", stock: "0", min: "" }])}>+ Agregar variante</button>
      <p className="err" role="alert" style={{ margin: "10px 0 0" }}>{err}</p>
      <div style={{ marginTop: 14, display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button className="btn" onClick={() => ref.current?.close()}>Cancelar</button>
        <button className="btn primary" disabled={pending} onClick={save}>{pending ? "Guardando…" : "Guardar"}</button>
      </div>
    </dialog>
  );
}
