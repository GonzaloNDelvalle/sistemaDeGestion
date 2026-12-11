"use client";
import { useEffect, useMemo, useState } from "react";
import { searchVariants } from "./actions";
import type { SaleVariant } from "./queries";

/** Búsqueda de productos en el servidor. `byId` recuerda todo lo que se vio (el carrito lo necesita aunque cambie la búsqueda). */
export function useVariantSearch(initial: SaleVariant[], inStockOnly = false) {
  const [q, setQ] = useState(""), [cat, setCat] = useState("");
  const [found, setFound] = useState<SaleVariant[] | null>(null), [seen, setSeen] = useState<SaleVariant[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!q.trim() && !cat) { setFound(null); return; }
    let off = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try { const r = await searchVariants({ q, cat, inStockOnly }); if (!off) { setFound(r); setSeen((s) => [...s, ...r]); } }
      finally { if (!off) setLoading(false); }
    }, 250);
    return () => { off = true; clearTimeout(t); };
  }, [q, cat, inStockOnly, initial]);
  const hits = found ?? (inStockOnly ? initial.filter((v) => v.stock > 0) : initial);
  const byId = useMemo(() => new Map([...seen, ...initial].map((v) => [v.id, v])), [seen, initial]);
  return { q, setQ, cat, setCat, hits, loading, byId };
}
