"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

/** Filtros guardados en la URL: la pantalla se arma en el servidor y se puede compartir o volver atrás. */
export function useUrlFilters() {
  const router = useRouter(), path = usePathname(), params = useSearchParams();
  const [pending, start] = useTransition();
  const get = (k: string) => params.get(k) ?? "";
  const set = (patch: Record<string, string | null>, keepPage = false) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    if (!keepPage) p.delete("page");
    const s = p.toString();
    start(() => router.replace(s ? `${path}?${s}` : path, { scroll: false }));
  };
  return { get, set, pending };
}

/** Caja de búsqueda que espera a que dejes de escribir antes de consultar. */
export function SearchBox({ param = "q", placeholder, label = "Buscar", flex = 2 }: { param?: string; placeholder: string; label?: string; flex?: number }) {
  const { get, set } = useUrlFilters();
  const [v, setV] = useState(get(param));
  useEffect(() => {
    if (v.trim() === get(param)) return; // sin cambios: no tocar la URL (ni la página)
    const t = setTimeout(() => set({ [param]: v.trim() || null }), 300);
    return () => clearTimeout(t);
  }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  return <label className="field" style={{ flex }}>{label}<input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} autoComplete="off" /></label>;
}

export function Pager({ page, pages, total, size }: { page: number; pages: number; total: number; size: number }) {
  const { set, pending } = useUrlFilters();
  if (total <= size) return <p className="muted small" style={{ margin: "10px 2px 0" }}>{total} {total === 1 ? "resultado" : "resultados"}</p>;
  const from = (page - 1) * size + 1, to = Math.min(total, page * size);
  return (
    <nav aria-label="Páginas" style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", marginTop: 12, opacity: pending ? 0.6 : 1 }}>
      <span className="muted small">{from}–{to} de {total}</span>
      <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button className="btn sm" disabled={page <= 1} onClick={() => set({ page: page - 1 > 1 ? String(page - 1) : null }, true)}>← Anterior</button>
        <span className="small">Página {page} de {pages}</span>
        <button className="btn sm" disabled={page >= pages} onClick={() => set({ page: String(page + 1) }, true)}>Siguiente →</button>
      </span>
    </nav>
  );
}
