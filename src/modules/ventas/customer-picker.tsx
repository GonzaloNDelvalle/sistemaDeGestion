"use client";
import { useState } from "react";
import { ars } from "@/lib/money";
import { matchWords } from "@/lib/text";
import type { SaleCustomer } from "./queries";

/** Elige una clienta buscando por nombre (no una lista larga). `value` vacío = sin clienta. */
export function CustomerPicker({ customers, value, onChange, label = "Clienta (opcional)", emptyText = "Sin clienta" }: { customers: SaleCustomer[]; value: string; onChange: (id: string) => void; label?: string; emptyText?: string }) {
  const [q, setQ] = useState(""), [open, setOpen] = useState(false);
  const picked = customers.find((c) => c.id === value);
  const hits = q.trim() ? customers.filter((c) => matchWords(c.name, q)).slice(0, 6) : customers.slice(0, 6);
  if (picked) {
    return (
      <div className="field">{label}
        <div className="chip" style={{ justifySelf: "start" }}>{picked.name}{picked.balance > 0 ? ` · saldo ${ars(picked.balance)}` : ""}
          <button type="button" aria-label="Quitar clienta" onClick={() => { onChange(""); setQ(""); }}>✕</button></div>
      </div>
    );
  }
  return (
    <div className="field" style={{ position: "relative" }}>
      <label>{label}<input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} placeholder={`${emptyText}: escribí para buscar`} autoComplete="off" /></label>
      {open && hits.length > 0 && (
        <div className="glass strong" role="listbox" style={{ position: "absolute", zIndex: 5, left: 0, right: 0, top: "100%", padding: 6, display: "grid", gap: 2 }}>
          {hits.map((c) => <button type="button" role="option" aria-selected={false} key={c.id} className="hit" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(c.id); setOpen(false); }}>
            <span>{c.name}</span><span className="muted small">{c.balance > 0 ? `saldo ${ars(c.balance)}` : ""}</span></button>)}
        </div>
      )}
    </div>
  );
}
