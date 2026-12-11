"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { fmtAR } from "@/lib/dates";
import { ars } from "@/lib/money";
import { matchWords } from "@/lib/text";
import type { SaleCustomer, SaleMethod, SaleVariant } from "@/modules/ventas/queries";
import { calcSale } from "@/modules/ventas/pricing";
import { createCustomer } from "@/modules/ventas/actions";
import type { ReturnRow } from "./queries";
import { CustomerPicker } from "@/modules/ventas/customer-picker";
import { useVariantSearch } from "@/modules/ventas/use-variant-search";
import { cancelReturn, receiveReturn, registerReturn, searchSales, type FoundSale } from "./actions";

const KIND: Record<string, string> = { REFUND: "Devolución", CREDIT: "Devolución", EXCHANGE: "Cambio" };
const REASONS = ["No le calzó", "Arrepentimiento", "Falla o defecto", "Se equivocó de talle o color", "Prefirió otro modelo", "Otro"];
const when = fmtAR;
const newId = () => crypto.randomUUID();

function resolution(r: ReturnRow) {
  const parts: string[] = [];
  if (r.kind === "EXCHANGE") parts.push("Cambio");
  if (r.refundAmount > 0) parts.push(`Reintegro ${ars(r.refundAmount)}${r.refundVia ? " · " + r.refundVia.toLowerCase() : ""}`);
  if (r.creditAmount > 0) parts.push(`Saldo a favor ${ars(r.creditAmount)}`);
  if (r.kind === "EXCHANGE" && !r.refundAmount && !r.creditAmount) parts.push("sin devolución de dinero");
  return parts.join(" · ");
}
const statusTag = (r: ReturnRow): [string, string] => r.status === "CANCELLED" ? ["Cancelada", ""] : r.status === "PENDING_RECEIPT" ? ["Falta recibir la prenda", "warn"] : r.lines.some((l) => l.condition === "DAMAGED") ? ["Recibida (con daño)", "bad"] : ["Recibida", "ok"];

type Props = { returns: ReturnRow[]; variants: SaleVariant[]; methods: SaleMethod[]; surcharge: number; canSeeMoney: boolean; canRefund: boolean };

export function DevolucionesClient(props: Props) {
  const { returns, canSeeMoney } = props;
  const [f, setF] = useState<"all" | "pending" | "done">("all");
  const [wiz, setWiz] = useState(false), [recv, setRecv] = useState<ReturnRow | null>(null), [det, setDet] = useState<ReturnRow | null>(null);
  const pend = returns.filter((r) => r.status === "PENDING_RECEIPT").length;
  const rows = returns.filter((r) => f === "all" || (f === "pending" ? r.status === "PENDING_RECEIPT" : r.status === "RECEIVED"));
  const live = returns.filter((r) => r.status !== "CANCELLED");
  const refunded = live.reduce((a, r) => a + r.refundAmount, 0);
  return (
    <>
      <div className="top" style={{ marginTop: -8 }}>
        <p className="muted" style={{ margin: 0 }}>El stock de la prenda vuelve cuando la recibís y la revisás, no al reintegrar.</p>
        <button className="btn primary" onClick={() => setWiz(true)}>+ Nuevo cambio o devolución</button>
      </div>
      <div className="kpis">
        <div className="kpi"><div className="eyebrow">Para recibir y revisar</div><div className="mid" style={{ color: pend ? "var(--warn)" : "inherit" }}>{pend}</div></div>
        <div className="kpi"><div className="eyebrow">Devoluciones</div><div className="mid">{live.filter((r) => r.kind !== "EXCHANGE").length}</div></div>
        <div className="kpi"><div className="eyebrow">Cambios</div><div className="mid">{live.filter((r) => r.kind === "EXCHANGE").length}</div></div>
        {canSeeMoney && <div className="kpi"><div className="eyebrow">Devuelto en dinero</div><div className="mid">{ars(refunded)}</div></div>}
      </div>
      <section className="glass panel">
        <div className="pills" style={{ marginBottom: 14 }} role="group" aria-label="Filtro">
          {([["all", "Todos"], ["pending", `Para recibir (${pend})`], ["done", "Recibidos"]] as const).map(([k, l]) => <button key={k} className={`pill${f === k ? " on" : ""}`} aria-pressed={f === k} onClick={() => setF(k)}>{l}</button>)}
        </div>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Nº</th><th>Fecha</th><th>Tipo</th><th>Clienta</th><th>Venta</th><th>Prendas devueltas</th><th>Resolución</th><th>Estado</th><th /></tr></thead><tbody>
          {rows.map((r) => { const [t, c] = statusTag(r); return (
            <tr key={r.id}>
              <td><strong>{r.number}</strong></td><td className="small">{when(r.at)}</td><td><span className="tag">{KIND[r.kind]}</span></td><td>{r.customer ?? "—"}</td><td className="muted small">{r.sale}</td>
              <td>{r.lines.map((l) => `${l.text} ${l.sub}`).join(", ")}</td><td className="small">{resolution(r)}</td><td><span className={`tag ${c}`}>{t}</span></td>
              <td style={{ whiteSpace: "nowrap" }}>{r.status === "PENDING_RECEIPT" && <button className="btn sm primary" onClick={() => setRecv(r)}>Recibir y revisar</button>} <button className="btn sm" onClick={() => setDet(r)}>Detalle</button></td>
            </tr>); })}
          {rows.length === 0 && <tr><td colSpan={9} className="muted" style={{ textAlign: "center", padding: 30 }}>No hay registros en este filtro.</td></tr>}
        </tbody></table></div>
      </section>
      {wiz && <Wizard {...props} onClose={() => setWiz(false)} />}
      {recv && <ReceiveDialog r={recv} onClose={() => setRecv(null)} />}
      {det && <DetailDialog r={det} canCancel={canSeeMoney} onClose={() => setDet(null)} />}
    </>
  );
}

function useDlg(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return { ref, onClose };
}

function ReceiveDialog({ r, onClose }: { r: ReturnRow; onClose: () => void }) {
  const router = useRouter(), d = useDlg(onClose);
  const [cond, setCond] = useState<Record<string, "OK" | "DAMAGED">>(Object.fromEntries(r.lines.map((l) => [l.id, "OK"])));
  const [err, setErr] = useState(""), [pending, start] = useTransition();
  const go = () => start(async () => {
    const res = await receiveReturn({ returnId: r.id, conditions: r.lines.map((l) => ({ lineId: l.id, condition: cond[l.id] })) });
    if (!res.ok) { setErr(res.error); router.refresh(); return; }
    router.refresh(); onClose();
  });
  return (
    <dialog ref={d.ref} className="glass-dlg" onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>Recibir y revisar · {r.number}</h2>
      <p className="muted small" style={{ marginTop: -6 }}>{KIND[r.kind]}{r.customer ? ` de ${r.customer}` : ""}. Revisá cada prenda antes de devolverla al stock.</p>
      <div style={{ display: "grid", gap: 12 }}>
        {r.lines.map((l) => (
          <div className="glass strong" style={{ padding: "12px 14px" }} key={l.id}>
            <strong>{l.text}</strong> · {l.sub}
            <label className="field" style={{ marginTop: 8 }}>Estado de la prenda<select value={cond[l.id]} onChange={(e) => setCond({ ...cond, [l.id]: e.target.value as "OK" | "DAMAGED" })}>
              <option value="OK">En buen estado: vuelve al stock</option><option value="DAMAGED">Dañada: se registra como merma y no vuelve</option></select></label>
          </div>))}
        <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>
      </div>
      <div style={{ marginTop: 16, display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button className="btn" onClick={() => d.ref.current?.close()}>Cancelar</button>
        <button className="btn primary" disabled={pending} onClick={go}>{pending ? "Guardando…" : "Confirmar recepción"}</button>
      </div>
    </dialog>
  );
}

function DetailDialog({ r, canCancel, onClose }: { r: ReturnRow; canCancel: boolean; onClose: () => void }) {
  const router = useRouter(), d = useDlg(onClose), [t, c] = statusTag(r);
  const [err, setErr] = useState(""), [pending, start] = useTransition(), [sure, setSure] = useState(false);
  const cancel = () => start(async () => { const x = await cancelReturn(r.id); if (!x.ok) { setErr(x.error); setSure(false); return; } router.refresh(); onClose(); });
  return (
    <dialog ref={d.ref} className="glass-dlg" onClose={onClose} style={{ width: "min(560px, 96vw)" }}>
      <h2 style={{ marginTop: 0 }}>{KIND[r.kind]} {r.number} <span className={`tag ${c}`} style={{ fontSize: 12, verticalAlign: "middle" }}>{t}</span></h2>
      <div className="small" style={{ display: "grid", gap: 6, marginBottom: 12 }}>
        <span>Clienta: <strong>{r.customer ?? "—"}</strong></span><span>Venta original: <strong>{r.sale}</strong> · registrada {when(r.at)}</span><span>Motivo: {r.reason}</span>
        <span>Resolución: <strong>{resolution(r) || "—"}</strong></span>{r.exchangeSale && <span>Venta nueva vinculada: <strong>{r.exchangeSale}</strong></span>}
        {r.receivedAt && <span>Recibida: {when(r.receivedAt)}</span>}
      </div>
      <div className="eyebrow">Prendas devueltas</div>
      <ul className="rows">{r.lines.map((l) => <li key={l.id}><span>{l.text}<span className="sub">{l.sub}</span></span><span><span className={`tag ${l.condition === "OK" ? "ok" : l.condition === "DAMAGED" ? "bad" : "warn"}`}>{l.condition === "OK" ? "Volvió al stock" : l.condition === "DAMAGED" ? "Dañada" : "Por recibir"}</span> <strong className="num">{ars(l.amount)}</strong></span></li>)}</ul>
      {r.exchangeLines.length > 0 && <><div className="eyebrow" style={{ marginTop: 12 }}>Se llevó</div><ul className="rows">{r.exchangeLines.map((l, i) => <li key={i}><span>{l.text}</span><strong className="num">{ars(l.amount)}</strong></li>)}</ul></>}
      <p className="err" role="alert" style={{ margin: "10px 0 0" }}>{err}</p>
      {canCancel && r.status === "PENDING_RECEIPT" && r.kind !== "EXCHANGE" && (sure
        ? <p className="small" style={{ margin: "10px 0 0" }}>¿Cancelar {r.number}? Las prendas quedan libres para devolverse de nuevo{r.creditAmount > 0 ? " y se descuenta el saldo a favor que se había dejado" : ""}. Si ya entregaste dinero, hay que resolverlo aparte. <button className="btn sm primary" disabled={pending} onClick={cancel}>Sí, cancelar</button> <button className="btn sm" onClick={() => setSure(false)}>No</button></p>
        : <p style={{ margin: "10px 0 0" }}><button className="btn sm" onClick={() => setSure(true)}>Cancelar esta devolución</button></p>)}
      <div style={{ marginTop: 14, textAlign: "right" }}><button className="btn primary" onClick={() => d.ref.current?.close()}>Cerrar</button></div>
    </dialog>
  );
}

/* ===== Asistente de alta ===== */
function Wizard({ variants, methods, surcharge, canRefund, onClose }: Props & { onClose: () => void }) {
  const router = useRouter(), d = useDlg(onClose);
  const [step, setStep] = useState(1);
  const [sq, setSq] = useState(""), [found, setFound] = useState<FoundSale[] | null>(null);
  const [sale, setSale] = useState<FoundSale | null>(null), [sel, setSel] = useState<Record<string, number>>({});
  const [kind, setKind] = useState<"RETURN" | "EXCHANGE">("RETURN"), [reason, setReason] = useState(REASONS[0]);
  const [res, setRes] = useState<"REFUND" | "CREDIT">(canRefund ? "REFUND" : "CREDIT"), [via, setVia] = useState<"same" | "cash" | "transfer">("same");
  const [custs, setCusts] = useState<SaleCustomer[]>([]), [cust, setCust] = useState(""), [newC, setNewC] = useState(false);
  const [nl, setNl] = useState<{ id: string; q: number }[]>([]), [method, setMethod] = useState(methods.find((m) => !m.isStoreCredit && !m.list)?.id ?? "");
  const [now, setNow] = useState<"" | "OK" | "DAMAGED">("");
  const [err, setErr] = useState(""), [pending, start] = useTransition(), [requestId] = useState(newId);
  const [done, setDone] = useState<{ number: string; ex: string | null; text: string } | null>(null);

  useEffect(() => { const t = setTimeout(() => { searchSales(sq).then(setFound); }, 250); return () => clearTimeout(t); }, [sq]);
  const { q: nq, setQ: setNq, hits: foundHits, byId } = useVariantSearch(variants, true);

  const retLines = sale ? sale.lines.filter((l) => (sel[l.id] ?? 0) > 0).map((l) => { const q = sel[l.id]; return { l, q, amount: q === l.left ? l.refundable : Math.round((l.refundable * q) / l.left) }; }) : [];
  const R = retLines.reduce((a, x) => a + x.amount, 0);
  const ex = kind === "EXCHANGE";
  const m = methods.find((x) => x.id === method);
  const newTotal = ex && m && nl.length ? calcSale({ lines: nl.map((x) => ({ cash: byId.get(x.id)!.cash, qty: x.q, noSurcharge: byId.get(x.id)!.noSurcharge })), discountPercent: 0, payments: [{ methodId: m.id, part: null }], methods: new Map([[m.id, { id: m.id, list: m.list, feePercent: 0 }]]), surchargePercent: surcharge }).total : 0;
  const diff = ex ? newTotal - R : 0;
  const leftover = ex ? Math.max(-diff, 0) : R;
  const needsRes = leftover > 0.5, needCust = needsRes && res === "CREDIT";
  const payMethods = methods.filter((x) => !x.isStoreCredit && !(x.onlyStore && sale?.channelKind !== "STORE" && sale?.channelKind !== "WEB"));
  const hits = foundHits.slice(0, 5);
  const custName = custs.find((c) => c.id === cust)?.name;

  const pick = (s: FoundSale) => { setSale(s); setSel({}); setCust(s.customerId ?? ""); if (s.customerId) setCusts((l) => l.some((x) => x.id === s.customerId) ? l : [...l, { id: s.customerId!, name: s.customerName ?? "", balance: 0 }]); setErr(""); };
  const setQ = (id: string, dl: number, max: number) => setSel((o) => ({ ...o, [id]: Math.max(0, Math.min(max, (o[id] ?? 0) + dl)) }));
  const addNew = (id: string) => { setErr(""); setNl((l) => l.some((x) => x.id === id) ? l.map((x) => x.id === id ? { ...x, q: Math.min(x.q + 1, byId.get(id)!.stock) } : x) : [...l, { id, q: 1 }]); };
  const setNQ = (id: string, dl: number) => setNl((l) => l.flatMap((x) => x.id !== id ? [x] : (x.q + dl <= 0 ? [] : [{ ...x, q: Math.min(x.q + dl, byId.get(id)!.stock) }])));

  const resText = () => ex ? (diff > 0.5 ? `Diferencia a cobrar ${ars(diff)} (${m?.name})` : diff < -0.5 ? `Diferencia a devolver ${ars(-diff)} · ${res === "CREDIT" ? "saldo a favor" : "reintegro"}` : "Cambio parejo, sin diferencia") : `${res === "CREDIT" ? "Saldo a favor" : "Reintegro"} ${ars(R)}`;

  const next = () => {
    setErr("");
    if (step === 1) { if (!sale) return setErr("Elegí la venta original."); if (!retLines.length) return setErr("Elegí al menos una prenda a devolver."); setStep(2); return; }
    if (step === 2) {
      if (ex && !nl.length) return setErr("Elegí la prenda que se lleva.");
      if (needCust && !cust) return setErr("Elegí la clienta para acreditar el saldo a favor.");
      setStep(3); return;
    }
    start(async () => {
      const r = await registerReturn({
        requestId, saleId: sale!.id, kind, lines: retLines.map((x) => ({ saleLineId: x.l.id, qty: x.q })), reason, resolution: needsRes ? res : null, refundVia: needsRes && res === "REFUND" ? via : null,
        customerId: cust || null, receiveNow: now || null, exchange: ex ? { lines: nl.map((x) => ({ variantId: x.id, qty: x.q })), methodId: method } : null,
      });
      if (!r.ok) { setErr(r.error); router.refresh(); return; }
      setDone({ number: r.number, ex: r.exchangeSale, text: resText() }); router.refresh();
    });
  };

  const stepName = ["Venta original", "Qué pasa", "Confirmar"];
  return (
    <dialog ref={d.ref} className="glass-dlg" onClose={onClose} style={{ width: "min(780px, 96vw)" }}>
      {done ? (
        <div className="ok-box">
          <div className="tick">✓</div><h2 style={{ margin: "0 0 4px" }}>{ex ? "Cambio" : "Devolución"} {done.number} registrada</h2>
          <p className="muted">{done.text}{done.ex ? ` · venta nueva ${done.ex}` : ""}</p>
          {now === "" ? <p className="small muted">La prenda devuelta quedó <strong>pendiente de recibir</strong>. Cuando llegue, tocá &quot;Recibir y revisar&quot; para devolverla al stock.</p> : <p className="small muted">La prenda ya se recibió{now === "OK" ? " y volvió al stock" : " y quedó como merma"}.</p>}
          <button className="btn primary" style={{ width: "100%", marginTop: 14 }} onClick={() => d.ref.current?.close()}>Listo</button>
        </div>
      ) : (
        <>
          <h2 style={{ marginTop: 0 }}>Nuevo cambio o devolución</h2>
          <div className="pills" style={{ marginBottom: 14 }} aria-label="Pasos">{stepName.map((s, i) => <span key={s} className={`pill${step === i + 1 ? " on" : ""}`} aria-current={step === i + 1 ? "step" : undefined} style={{ cursor: "default" }}>{i + 1}. {s}</span>)}</div>

          {step === 1 && <>
            <label className="field">Buscar venta por número o clienta<input value={sq} onChange={(e) => setSq(e.target.value)} placeholder="Ej.: L-0141 o Sofía" autoComplete="off" /></label>
            <div style={{ margin: "10px 0" }}>
              {found === null ? <p className="muted">Buscando…</p> : found.length === 0 ? <p className="muted">Sin resultados.</p> : found.map((s) => (
                <button key={s.id} className={`hit${sale?.id === s.id ? " sel" : ""}`} onClick={() => pick(s)}>
                  <span><strong>{s.number}</strong> · {s.channel} · {when(s.at)}<br /><span className="muted small">{s.customerName ?? "Sin clienta"} · {s.pay} · {s.lines.map((l) => `${l.sold}× ${l.name} ${l.size}`).join(", ")}</span></span>
                  <strong className="num">{ars(s.total)}</strong>
                </button>))}
            </div>
            {sale && <>
              <div className="eyebrow" style={{ marginBottom: 6 }}>¿Qué prendas devuelve?</div>
              {sale.lines.map((l) => (
                <div className="cartline" style={{ gridTemplateColumns: "1fr auto 100px" }} key={l.id}>
                  <div>{l.name} · {l.size}{l.color ? ` · ${l.color}` : ""}<br /><span className="muted small">{l.left > 0 ? `Pagó ${ars(l.refundable)} por las ${l.left} que quedan` : "Ya devuelta completa"}</span></div>
                  <div className="qty"><button className="btn sm" disabled={l.left <= 0} onClick={() => setQ(l.id, -1, l.left)} aria-label="Menos">−</button>{sel[l.id] ?? 0}<button className="btn sm" disabled={l.left <= 0} onClick={() => setQ(l.id, 1, l.left)} aria-label="Más">+</button></div>
                  <div className="num" style={{ textAlign: "right" }}>{sel[l.id] ? ars(retLines.find((x) => x.l.id === l.id)?.amount ?? 0) : ""}</div>
                </div>))}
            </>}
          </>}

          {step === 2 && <>
            <div className="pills" role="group" aria-label="Tipo">{([["RETURN", "Devolución"], ["EXCHANGE", "Cambio por otra prenda"]] as const).map(([k, l]) => <button key={k} className={`pill${kind === k ? " on" : ""}`} aria-pressed={kind === k} onClick={() => { setKind(k); setErr(""); }}>{l}</button>)}</div>
            <label className="field" style={{ marginTop: 12 }}>Motivo<select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((x) => <option key={x}>{x}</option>)}</select></label>
            {ex && <>
              <div className="eyebrow" style={{ margin: "14px 0 6px" }}>Se lleva</div>
              <input value={nq} onChange={(e) => setNq(e.target.value)} placeholder="Buscar la prenda nueva (nombre, color o talle)" autoComplete="off" />
              <div style={{ margin: "6px 0" }}>{hits.map((v) => <button key={v.id} className="hit" onClick={() => addNew(v.id)}><span>{v.hex && <span className="sw" style={{ background: v.hex }} />}{v.name} · {v.size}{v.color ? ` · ${v.color}` : ""}<br /><span className="muted small">quedan {v.stock}</span></span><strong className="num">{ars(v.cash)}</strong></button>)}</div>
              {nl.map((x) => { const v = byId.get(x.id)!; return (
                <div className="cartline" style={{ gridTemplateColumns: "1fr auto 100px 28px" }} key={x.id}>
                  <div>{v.name} · {v.size}{v.color ? ` · ${v.color}` : ""}</div>
                  <div className="qty"><button className="btn sm" onClick={() => setNQ(x.id, -1)}>−</button>{x.q}<button className="btn sm" disabled={x.q >= v.stock} onClick={() => setNQ(x.id, 1)}>+</button></div>
                  <div className="num" style={{ textAlign: "right" }}>{ars(v.cash * x.q)}</div><button className="x" onClick={() => setNQ(x.id, -999)} aria-label="Quitar">×</button>
                </div>); })}
              <label className="field" style={{ marginTop: 10 }}>Medio para la diferencia<select value={method} onChange={(e) => setMethod(e.target.value)}>{payMethods.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            </>}
            <div className="glass strong" style={{ padding: "12px 16px", margin: "14px 0", display: "grid", gap: 4 }}>
              <div className="totline"><span className="muted">Devuelve</span><span className="num">{ars(R)}</span></div>
              {ex && <><div className="totline"><span className="muted">Se lleva</span><span className="num">{ars(newTotal)}</span></div>
                <div className="totline"><strong>{diff > 0.5 ? "Diferencia a cobrar" : diff < -0.5 ? "Diferencia a devolver" : "Diferencia"}</strong><strong className="num">{ars(Math.abs(diff))}</strong></div></>}
            </div>
            {needsRes && <>
              <div className="eyebrow" style={{ marginBottom: 6 }}>{ex ? "Cómo se devuelve la diferencia" : "Cómo se resuelve"}</div>
              <div className="pills">{([["REFUND", "Reintegro de dinero"], ["CREDIT", "Saldo a favor"]] as const).filter(([k]) => canRefund || k === "CREDIT").map(([k, l]) => <button key={k} className={`pill${res === k ? " on" : ""}`} aria-pressed={res === k} onClick={() => setRes(k)}>{l}</button>)}</div>
              {!canRefund && <p className="muted small" style={{ margin: "8px 0 0" }}>El reintegro de dinero lo registra la dueña. Acá podés dejar saldo a favor.</p>}
              {res === "REFUND" && <label className="field" style={{ marginTop: 10 }}>Reintegro<select value={via} onChange={(e) => setVia(e.target.value as typeof via)}>
                <option value="same">Por el mismo medio de la venta ({sale?.pay})</option><option value="cash">En efectivo</option><option value="transfer">Por transferencia</option></select></label>}
            </>}
            <div style={{ display: "flex", gap: 8, alignItems: "end", marginTop: 14 }}>
              <div style={{ flex: 1 }}><CustomerPicker customers={custs} value={cust} onChange={(id, c) => { if (c) setCusts((l) => l.some((x) => x.id === c.id) ? l : [...l, c]); setCust(id); }} label={`Clienta ${needCust ? "(obligatoria para el saldo a favor)" : "(opcional)"}`} emptyText={sale?.customerId ? "Sin asignar" : "Sin clienta registrada"} /></div>
              <button className="btn" onClick={() => setNewC(true)}>+ Nueva</button>
            </div>
          </>}

          {step === 3 && <>
            <div className="glass strong" style={{ padding: "16px 18px", display: "grid", gap: 8 }}>
              <div><strong>{ex ? "Cambio" : "Devolución"}</strong> · venta {sale?.number} · motivo: {reason}</div>
              <div className="small">Devuelve: {retLines.map((x) => `${x.q}× ${x.l.name} ${x.l.size}`).join(", ")} ({ars(R)})</div>
              {ex && <div className="small">Se lleva: {nl.map((x) => `${x.q}× ${byId.get(x.id)!.name} ${byId.get(x.id)!.size}`).join(", ")} ({ars(newTotal)})</div>}
              <div style={{ fontSize: 18 }}><strong>{resText()}</strong></div>{(needCust || cust) && custName && <div className="small">Clienta: {custName}</div>}
            </div>
            <div className="glass strong" style={{ padding: "12px 16px", margin: "12px 0 0" }}>
              <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={now !== ""} onChange={(e) => setNow(e.target.checked ? "OK" : "")} /> <span><strong>La prenda ya está acá</strong>: recibirla ahora</span></label>
              {now !== "" && <label className="field" style={{ marginTop: 8 }}>Estado de la prenda<select value={now} onChange={(e) => setNow(e.target.value as "OK" | "DAMAGED")}><option value="OK">En buen estado: vuelve al stock</option><option value="DAMAGED">Dañada: se registra como merma y no vuelve</option></select></label>}
            </div>
            <ul className="small muted" style={{ margin: "12px 0 0", paddingLeft: 18 }}>
              {now === "" ? <li>La prenda devuelta queda <strong>pendiente de recibir</strong>: el stock vuelve cuando la recibas y la revises.</li> : <li>La prenda se recibe ahora: {now === "OK" ? "vuelve al stock" : "queda como merma"}.</li>}
              {ex && <li>La prenda nueva se descuenta del stock ahora y queda como venta vinculada.</li>}
              {needCust && <li>El saldo a favor se acredita ahora en la ficha de la clienta.</li>}
            </ul>
          </>}

          <p className="err" role="alert">{err}</p>
          <div style={{ marginTop: 12, display: "flex", justifyContent: "space-between" }}>
            <button className="btn" onClick={() => step === 1 ? d.ref.current?.close() : (setStep(step - 1), setErr(""))}>{step === 1 ? "Cancelar" : "Atrás"}</button>
            <button className="btn primary" disabled={pending} onClick={next}>{step === 3 ? (pending ? "Registrando…" : "Confirmar") : "Siguiente"}</button>
          </div>
        </>)}
      {newC && <NewCustomer onClose={() => setNewC(false)} onCreated={(c) => { setCusts((l) => [...l, { ...c, balance: 0 }].sort((a, b) => a.name.localeCompare(b.name, "es"))); setCust(c.id); setNewC(false); }} />}
    </dialog>
  );
}

function NewCustomer({ onClose, onCreated }: { onClose: () => void; onCreated: (c: { id: string; name: string }) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const [name, setName] = useState(""), [phone, setPhone] = useState(""), [err, setErr] = useState(""), [pending, start] = useTransition();
  const save = () => start(async () => { const r = await createCustomer({ name, phone }); if (!r.ok) setErr(r.error); else onCreated(r); });
  return (
    <dialog ref={ref} className="glass-dlg" onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>Nueva clienta</h2>
      <div style={{ display: "grid", gap: 12 }}>
        <label className="field">Nombre<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus /></label>
        <label className="field">Teléfono (opcional)<input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={40} /></label>
        <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>
      </div>
      <div style={{ marginTop: 16, display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button className="btn" onClick={() => ref.current?.close()}>Cancelar</button>
        <button className="btn primary" disabled={pending} onClick={save}>{pending ? "Guardando…" : "Guardar"}</button>
      </div>
    </dialog>
  );
}
