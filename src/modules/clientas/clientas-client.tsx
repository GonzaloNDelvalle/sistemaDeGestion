"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { fmtAR } from "@/lib/dates";
import { ars } from "@/lib/money";
import { matchWords } from "@/lib/text";
import type { CustomerRow } from "./queries";
import { getCustomerDetail, saveCustomer, setCustomerActive, type CustomerDetail } from "./actions";

const CREDIT: Record<string, string> = { RETURN: "Devolución", SALE_PAYMENT: "Usado en una venta", SALE_VOID: "Venta anulada", MANUAL: "Ajuste" };

export function ClientasClient({ rows, isOwner }: { rows: CustomerRow[]; isOwner: boolean }) {
  const [q, setQ] = useState(""), [inactive, setInactive] = useState(false), [onlyBalance, setOnlyBalance] = useState(false);
  const [edit, setEdit] = useState<CustomerRow | "new" | null>(null), [det, setDet] = useState<CustomerRow | null>(null);
  const list = rows.filter((r) => (inactive || r.isActive) && (!onlyBalance || r.balance > 0) && matchWords(`${r.name} ${r.phone ?? ""} ${r.email ?? ""}`, q));
  const totalBalance = rows.reduce((a, r) => a + r.balance, 0);
  return (
    <>
      <div className="top" style={{ marginTop: -8 }}>
        <p className="muted" style={{ margin: 0 }}>{rows.filter((r) => r.isActive).length} {rows.filter((r) => r.isActive).length === 1 ? "clienta" : "clientas"} · saldo a favor total {ars(totalBalance)}</p>
        <button className="btn primary" onClick={() => setEdit("new")}>+ Nueva clienta</button>
      </div>
      <section className="glass panel">
        <div className="field-row" style={{ alignItems: "end", marginBottom: 12 }}>
          <label className="field">Buscar<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, teléfono o email" autoComplete="off" /></label>
          <label className="field" style={{ flex: "none", flexDirection: "row", alignItems: "center", gap: 8 }}><input type="checkbox" checked={onlyBalance} onChange={(e) => setOnlyBalance(e.target.checked)} /> Solo con saldo a favor</label>
          {isOwner && <label className="field" style={{ flex: "none", flexDirection: "row", alignItems: "center", gap: 8 }}><input type="checkbox" checked={inactive} onChange={(e) => setInactive(e.target.checked)} /> Mostrar inactivas</label>}
        </div>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Nombre</th><th>Teléfono</th><th className="r">Compras</th><th className="r">Total comprado</th><th>Última compra</th><th className="r">Saldo a favor</th><th /></tr></thead><tbody>
          {list.map((r) => (
            <tr key={r.id} style={r.isActive ? undefined : { opacity: 0.55 }}>
              <td><strong>{r.name}</strong>{!r.isActive && <> <span className="tag">Inactiva</span></>}</td><td>{r.phone ?? "—"}</td>
              <td className="r">{r.salesCount}</td><td className="r num">{ars(r.spent)}</td><td className="small">{r.last ? fmtAR(r.last).slice(0, 10) : "—"}</td>
              <td className="r num">{r.balance > 0 ? <strong>{ars(r.balance)}</strong> : "—"}</td>
              <td style={{ whiteSpace: "nowrap" }}><button className="btn sm" onClick={() => setDet(r)}>Ver</button> <button className="btn sm" onClick={() => setEdit(r)}>Editar</button></td>
            </tr>))}
          {list.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: "center", padding: 30 }}>{rows.length === 0 ? "Todavía no hay clientas. Se crean acá o desde una venta." : "Sin resultados."}</td></tr>}
        </tbody></table></div>
      </section>
      {edit && <EditDialog c={edit === "new" ? null : edit} isOwner={isOwner} onClose={() => setEdit(null)} />}
      {det && <DetailDialog c={det} onClose={() => setDet(null)} />}
    </>
  );
}

function useDlg(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return { ref, onClose };
}

function EditDialog({ c, isOwner, onClose }: { c: CustomerRow | null; isOwner: boolean; onClose: () => void }) {
  const router = useRouter(), d = useDlg(onClose);
  const [f, setF] = useState({ name: c?.name ?? "", phone: c?.phone ?? "", email: c?.email ?? "", notes: c?.notes ?? "" });
  const [err, setErr] = useState(""), [pending, start] = useTransition();
  const save = () => start(async () => { const r = await saveCustomer({ id: c?.id ?? null, ...f }); if (!r.ok) setErr(r.error); else { router.refresh(); onClose(); } });
  const toggle = () => start(async () => { await setCustomerActive(c!.id, !c!.isActive); router.refresh(); onClose(); });
  return (
    <dialog ref={d.ref} className="glass-dlg" onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>{c ? "Editar clienta" : "Nueva clienta"}</h2>
      <div style={{ display: "grid", gap: 12 }}>
        <label className="field">Nombre<input value={f.name} onChange={(e) => { setF({ ...f, name: e.target.value }); setErr(""); }} maxLength={80} autoFocus /></label>
        <label className="field">Teléfono<input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" maxLength={40} /></label>
        <label className="field">Email<input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} maxLength={120} /></label>
        <label className="field">Notas<input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={300} placeholder="Talle habitual, gustos…" /></label>
        <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>
      </div>
      <div style={{ marginTop: 16, display: "flex", gap: 10, justifyContent: "space-between" }}>
        <span>{c && isOwner && <button className="btn" disabled={pending} onClick={toggle}>{c.isActive ? "Desactivar" : "Activar"}</button>}</span>
        <span style={{ display: "flex", gap: 10 }}><button className="btn" onClick={() => d.ref.current?.close()}>Cancelar</button><button className="btn primary" disabled={pending} onClick={save}>{pending ? "Guardando…" : "Guardar"}</button></span>
      </div>
    </dialog>
  );
}

function DetailDialog({ c, onClose }: { c: CustomerRow; onClose: () => void }) {
  const d = useDlg(onClose);
  const [det, setDet] = useState<CustomerDetail | null>(null);
  useEffect(() => { getCustomerDetail(c.id).then(setDet); }, [c.id]);
  return (
    <dialog ref={d.ref} className="glass-dlg" onClose={onClose} style={{ width: "min(580px, 96vw)" }}>
      <h2 style={{ marginTop: 0 }}>{c.name}</h2>
      <p className="muted small" style={{ marginTop: -6 }}>{[c.phone, c.email].filter(Boolean).join(" · ") || "Sin datos de contacto"}{c.notes ? ` · ${c.notes}` : ""}</p>
      <div className="kpis"><div className="kpi"><div className="eyebrow">Saldo a favor</div><div className="mid num">{ars(c.balance)}</div></div><div className="kpi"><div className="eyebrow">Compras</div><div className="mid">{c.salesCount}</div></div><div className="kpi"><div className="eyebrow">Total comprado</div><div className="mid num">{ars(c.spent)}</div></div></div>
      {!det ? <p className="muted">Cargando…</p> : <>
        <div className="eyebrow" style={{ marginTop: 12 }}>Últimas compras</div>
        {det.sales.length === 0 ? <p className="muted small">Sin compras registradas.</p> : <ul className="rows">{det.sales.map((s) => <li key={s.id} style={s.voided ? { opacity: 0.55 } : undefined}><span>{s.number}{s.voided && <> <span className="tag bad">Anulada</span></>}<span className="sub">{fmtAR(s.at)}</span></span><strong className="num">{ars(s.total)}</strong></li>)}</ul>}
        <div className="eyebrow" style={{ marginTop: 12 }}>Movimientos del saldo a favor</div>
        {det.credits.length === 0 ? <p className="muted small">Sin movimientos.</p> : <ul className="rows">{det.credits.map((m) => <li key={m.id}><span>{CREDIT[m.type] ?? m.type}<span className="sub">{fmtAR(m.at)}{m.note ? ` · ${m.note}` : ""}</span></span><strong className="num" style={{ color: m.amount < 0 ? "var(--bad)" : "var(--ok)" }}>{m.amount < 0 ? "− " : "+ "}{ars(Math.abs(m.amount))}</strong></li>)}</ul>}
      </>}
      <div style={{ marginTop: 14, textAlign: "right" }}><button className="btn primary" onClick={() => d.ref.current?.close()}>Cerrar</button></div>
    </dialog>
  );
}
