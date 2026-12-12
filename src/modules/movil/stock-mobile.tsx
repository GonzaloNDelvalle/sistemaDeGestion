"use client";
import { useEffect, useState } from "react";
import { useUrlFilters } from "@/components/url-filters";
import type { StockRow } from "@/modules/stock/queries";
import { Icon } from "./ui";

const EST = [["all", "Todo"], ["low", "Poco stock"], ["out", "Agotado"]] as const;
const state = (r: StockRow): [string, string] => (r.stock <= 0 ? ["Agotado", "bad"] : r.stock <= r.min ? ["Poco", "warn"] : ["OK", "ok"]);

export function StockMobile({ rows, total, page, pages, kpis, categories }: { rows: StockRow[]; total: number; page: number; pages: number; kpis: { units: number; low: number; out: number }; categories: { id: string; label: string }[] }) {
  const f = useUrlFilters();
  const est = f.get("est") || "all", cat = f.get("cat");
  const [q, setQ] = useState(f.get("q"));
  useEffect(() => {
    if (q === f.get("q")) return;
    const t = setTimeout(() => f.set({ q: q.trim() || null }), 350);
    return () => clearTimeout(t);
  });
  const go = (n: number) => { f.set({ page: n > 1 ? String(n) : null }, true); window.scrollTo({ top: 0 }); };
  return (
    <main className="mx-main" aria-busy={f.pending}>
      <div className="mx-kpis">
        <div className="mx-card sm mx-kpi"><div className="l">Unidades</div><div className="v num">{kpis.units}</div></div>
        <div className="mx-card sm mx-kpi"><div className="l">Para reponer</div><div className="v num" style={{ color: "var(--warn)" }}>{kpis.low + kpis.out}</div></div>
      </div>
      <div className="mx-search"><Icon name="search" size={20} /><input className="mx-input" type="search" inputMode="search" placeholder="Buscar prenda, talle o color" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" /></div>
      <div className="mx-chips" role="group" aria-label="Estado">
        {EST.map(([k, l]) => <button key={k} className={`mx-chip${est === k ? " on" : ""}`} aria-pressed={est === k} onClick={() => f.set({ est: k === "all" ? null : k })}>{l}</button>)}
      </div>
      <div className="mx-chips" role="group" aria-label="Categoría">
        <button className={`mx-chip${!cat ? " on" : ""}`} aria-pressed={!cat} onClick={() => f.set({ cat: null })}>Todas</button>
        {categories.map((c) => <button key={c.id} className={`mx-chip${cat === c.id ? " on" : ""}`} aria-pressed={cat === c.id} onClick={() => f.set({ cat: c.id })}>{c.label}</button>)}
      </div>
      <section className="mx-card" style={{ padding: "6px 16px" }}>
        {rows.length === 0 ? <p className="mx-empty">Ninguna prenda coincide.</p> : (
          <ul className="mx-list">
            {rows.map((r) => { const [t, c] = state(r); return (
              <li key={r.id}>
                <span style={{ minWidth: 0 }}>
                  <strong>{r.product}</strong>
                  <span className="sub">{r.hex && <i className="mx-sw" style={{ background: r.hex }} />}{r.size}{r.color ? ` · ${r.color}` : ""}</span>
                </span>
                <span style={{ textAlign: "right", flex: "none" }}>
                  <strong className="num" style={{ fontSize: 20 }}>{r.stock}</strong><br /><span className={`mx-tag ${c}`}>{t}</span>
                </span>
              </li>); })}
          </ul>
        )}
      </section>
      {pages > 1 && (
        <div className="mx-pager">
          <button className="mx-btn" disabled={page <= 1} onClick={() => go(page - 1)}>← Anterior</button>
          <span className="muted small">{page} / {pages}</span>
          <button className="mx-btn" disabled={page >= pages} onClick={() => go(page + 1)}>Siguiente →</button>
        </div>
      )}
      <p className="muted small" style={{ textAlign: "center", margin: 0 }}>{total} prendas · para ajustar el stock usá la versión completa</p>
    </main>
  );
}
