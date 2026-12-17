"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ars } from "@/lib/money";
import { parseNum } from "@/lib/number";
import { cashDiscountFromSurcharge, fmtPercent, listPrice } from "@/lib/money";
import { CustomerPicker } from "./customer-picker";
import { useVariantSearch } from "./use-variant-search";
import type { SaleChannel, SaleCustomer, SaleMethod, SaleVariant } from "./queries";
import { calcSale } from "./pricing";
import { confirmSale, createCustomer } from "./actions";

const REASONS = ["Promoción", "Clienta frecuente", "Prenda con detalle", "Precio acordado", "Otro"];
type Pay = { m: string; part: string };
type Done = { number: string; total: number; summary: string; channel: string };
const num = parseNum;
const newId = () => crypto.randomUUID();

export function VentaClient(props: { variants: SaleVariant[]; methods: SaleMethod[]; channels: SaleChannel[]; categories: { id: string; label: string }[]; surcharge: number; canSeeFees: boolean; maxDiscount: number }) {
  const { variants, categories, methods, channels, surcharge, canSeeFees, maxDiscount } = props;
  const router = useRouter();
  const [ch, setCh] = useState(channels[0]?.id ?? "");
  const [custs, setCusts] = useState<SaleCustomer[]>([]);
  const [cust, setCust] = useState("");
  const { q, setQ, cat, setCat, hits, loading, byId } = useVariantSearch(variants);
  const [cart, setCart] = useState<{ id: string; q: number }[]>([]);
  const [disc, setDisc] = useState("0"), [reason, setReason] = useState(""), [note, setNote] = useState("");
  const [pays, setPays] = useState<Pay[]>([{ m: methods[0]?.id ?? "", part: "" }]);
  const [err, setErr] = useState(""), [pending, start] = useTransition();
  const [requestId, setRequestId] = useState(newId);
  const [done, setDone] = useState<Done | null>(null);
  const [newCust, setNewCust] = useState(false);

  const channel = channels.find((c) => c.id === ch);
  const customer = custs.find((c) => c.id === cust);
  const methodById = useMemo(() => new Map(methods.map((m) => [m.id, m])), [methods]);
  const avail = methods.filter((m) => !(m.onlyStore && channel?.kind !== "STORE") && !(m.isStoreCredit && !(customer && customer.balance > 0)));
  // Si el medio elegido deja de estar disponible (cambio de canal o de clienta), vuelve al primero disponible
  useEffect(() => {
    const ok = new Set(avail.map((m) => m.id));
    setPays((ps) => ps.some((p) => !ok.has(p.m)) ? ps.map((p) => ok.has(p.m) ? p : { ...p, m: avail[0]?.id ?? "" }) : ps);
  }, [ch, cust]); // eslint-disable-line react-hooks/exhaustive-deps

  const inCart = (id: string) => cart.find((l) => l.id === id)?.q ?? 0;

  const discN = Math.min(100, Math.max(0, num(disc) ?? 0));
  const calc = calcSale({
    lines: cart.map((l) => ({ cash: byId.get(l.id)!.cash, qty: l.q, noSurcharge: byId.get(l.id)!.noSurcharge })),
    discountPercent: discN,
    payments: pays.map((p) => ({ methodId: p.m, part: num(p.part) })),
    methods: new Map(methods.map((m) => [m.id, { id: m.id, list: m.list, feePercent: m.feePercent }])),
    surchargePercent: surcharge,
  });
  const credit = calc.payments.filter((x) => methodById.get(x.methodId)?.isStoreCredit).reduce((a, x) => a + x.charged, 0);
  const problem = !cart.length ? "Agregá al menos un producto." : discN > maxDiscount ? (maxDiscount > 0 ? `Podés dar hasta ${maxDiscount}% de descuento. Para más, que la venta la cargue la dueña.` : "Las vendedoras no pueden dar descuentos.")
    : discN > 0 && !reason ? "El descuento necesita un motivo."
    : Math.abs(calc.sumParts - calc.target) > 0.5 ? (calc.sumParts > calc.target ? "Los medios de pago superan el total." : "Falta cubrir parte del total.")
    : customer && credit > customer.balance + 0.5 ? "El saldo a favor no alcanza." : "";

  const add = (id: string) => { setErr(""); setCart((c) => c.some((l) => l.id === id) ? c.map((l) => l.id === id ? { ...l, q: Math.min(l.q + 1, byId.get(id)!.stock) } : l) : [...c, { id, q: 1 }]); };
  const setQty = (id: string, d: number) => setCart((c) => c.flatMap((l) => { if (l.id !== id) return [l]; const n = Math.min(l.q + d, byId.get(id)!.stock); return n <= 0 ? [] : [{ ...l, q: n }]; }));
  const addPay = () => setPays((ps) => [...ps.map((p, i) => i === ps.length - 1 && p.part === "" ? { ...p, part: String(Math.round(calc.payments[i]?.part ?? 0)) } : p), { m: avail.find((m) => !m.isStoreCredit && !m.list)?.id ?? avail[0]?.id ?? "", part: "" }]);
  const rmPay = (i: number) => setPays((ps) => { const n = ps.filter((_, j) => j !== i); n[n.length - 1] = { ...n[n.length - 1], part: "" }; return n; });

  const confirm = () => {
    if (problem) { setErr(problem); return; }
    setErr("");
    start(async () => {
      const r = await confirmSale({
        requestId, channelId: ch, customerId: cust || null,
        lines: cart.map((l) => ({ variantId: l.id, qty: l.q })), discountPercent: discN, discountReason: discN > 0 ? reason : null, notes: note || null,
        payments: pays.map((p) => ({ methodId: p.m, part: num(p.part) })), expectedTotal: calc.total,
      });
      if (!r.ok) { setErr(r.error); router.refresh(); return; }
      setDone({ number: r.number, total: r.total, channel: channel?.name ?? "", summary: cart.map((l) => `${l.q}× ${byId.get(l.id)!.name} ${byId.get(l.id)!.size}`).join(", ") });
      setCart([]); setDisc("0"); setReason(""); setNote(""); setPays([{ m: avail[0]?.id ?? "", part: "" }]); setRequestId(newId()); setCust("");
      router.refresh();
    });
  };

  if (channels.length === 0) return <p className="muted">No hay canales de venta activos. Corré la carga inicial (db:seed).</p>;
  return (
    <>
      <div className="top" style={{ marginTop: -8 }}>
        <p className="muted" style={{ margin: 0 }}>Se arma a precio efectivo / transferencia; el precio de lista (efectivo {fmtPercent(cashDiscountFromSurcharge(surcharge))} menos) se aplica según el medio de pago.</p>
        <div className="pills" role="group" aria-label="Canal">{channels.map((c) => <button key={c.id} className={`pill${ch === c.id ? " on" : ""}`} aria-pressed={ch === c.id} onClick={() => { setCh(c.id); setErr(""); }}>{c.name}</button>)}</div>
      </div>
      <div className="sale-grid">
        <section className="glass panel" aria-label="Productos">
          <h2>Productos</h2>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, SKU, color o talle" autoComplete="off" aria-label="Buscar producto" />
          <div className="pills" style={{ margin: "12px 0" }}><button className={`pill${cat === "" ? " on" : ""}`} aria-pressed={cat === ""} onClick={() => setCat("")}>Todas</button>{categories.map((c) => <button key={c.id} className={`pill${cat === c.id ? " on" : ""}`} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>)}</div>
          <div>
            {(q.trim() || cat ? hits : []).map((v) => { const free = v.stock - inCart(v.id); return (
              <button key={v.id} className="hit" disabled={free <= 0} onClick={() => add(v.id)}>
                <span>{v.hex && <span className="sw" style={{ background: v.hex }} />}<strong>{v.name}</strong> · {v.size}{v.color ? ` · ${v.color}` : ""}<br /><span className="muted small">{v.sku} · {free <= 0 ? "sin stock disponible" : `quedan ${free}`}</span></span>
                <span style={{ textAlign: "right" }}><strong className="num">{ars(v.cash)}</strong><br /><span className="muted small">{v.noSurcharge ? "sin recargo" : `lista ${ars(listPrice(v.cash, surcharge))}`}</span>{v.noSurcharge && <><br /><span className="tag">Sin recargo</span></>}{v.stock > 0 && v.stock <= v.min && <><br /><span className="tag warn">Poco stock</span></>}</span>
              </button>); })}
            {!q.trim() && !cat && <p className="muted">Buscá un producto por nombre, SKU, color o talle, o elegí una categoría.</p>}
            {(q.trim() || cat) && hits.length === 0 && <p className="muted">{loading ? "Buscando…" : "Sin resultados."}</p>}
            {hits.length >= 40 && <p className="muted small">Mostrando los primeros 40: escribí más del nombre, talle o color para afinar.</p>}
          </div>
        </section>

        <section className="glass panel" aria-label="Venta actual">
          <h2>Venta actual</h2>
          <div style={{ display: "flex", gap: 8, alignItems: "end", marginBottom: 12 }}>
            <div style={{ flex: 1 }}><CustomerPicker customers={custs} value={cust} onChange={(id, c) => { if (c) setCusts((l) => l.some((x) => x.id === c.id) ? l : [...l, c]); setCust(id); }} /></div>
            <button className="btn sm" onClick={() => setNewCust(true)}>+ Nueva</button>
          </div>
          {cart.length ? cart.map((l) => { const v = byId.get(l.id)!; return (
            <div className="cartline" key={l.id}>
              <div>{v.name}<br /><span className="muted small">{v.hex && <span className="sw" style={{ background: v.hex }} />}{v.size}{v.color ? ` · ${v.color}` : ""}</span></div>
              <div className="qty"><button className="btn sm" onClick={() => setQty(l.id, -1)} aria-label="Menos">−</button>{l.q}<button className="btn sm" onClick={() => setQty(l.id, 1)} disabled={l.q >= v.stock} aria-label="Más">+</button></div>
              <div className="num" style={{ textAlign: "right" }}>{ars(v.cash * l.q)}</div>
              <button className="x" onClick={() => setQty(l.id, -999)} aria-label="Quitar">×</button>
            </div>); }) : <p className="muted">Tocá un producto de la lista para agregarlo.</p>}

          <div className="field-row" style={{ margin: "14px 0" }}>
            <label className="field">Descuento %{maxDiscount < 100 ? ` (hasta ${maxDiscount})` : ""}<input inputMode="decimal" value={disc} onChange={(e) => { setDisc(e.target.value); setErr(""); }} /></label>
            <label className="field">Motivo {discN > 0 ? "(obligatorio)" : ""}<select value={reason} onChange={(e) => { setReason(e.target.value); setErr(""); }}><option value="">—</option>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></label>
          </div>

          <div className="eyebrow" style={{ margin: "6px 0 8px" }}>Cobro</div>
          {pays.map((p, i) => { const r = calc.payments[i]; const m = methodById.get(p.m); const resto = p.part === "" && i === pays.length - 1; return (
            <div className="paybox" key={i}>
              <label className="field">Medio<select value={p.m} onChange={(e) => setPays((ps) => ps.map((x, j) => j === i ? { ...x, m: e.target.value } : x))}>{avail.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
              <label className="field">Parte (a precio efectivo)<input inputMode="decimal" placeholder={resto ? `El resto: ${Math.round(r?.part ?? 0)}` : "0"} value={p.part} onChange={(e) => { setPays((ps) => ps.map((x, j) => j === i ? { ...x, part: e.target.value } : x)); setErr(""); }} /></label>
              {pays.length > 1 ? <button className="x" onClick={() => rmPay(i)} aria-label="Quitar medio">×</button> : <span />}
              <div className="cobra">Cobra <strong className="num">{ars(r?.charged ?? 0)}</strong>{m?.list && r && r.charged > r.part ? " · incluye recargo de lista" : ""}{m?.onlyStore && m.feePercent === 0 && /débito/i.test(m.name) ? " · el local absorbe la comisión" : ""}</div>
            </div>); })}
          <button className="btn sm" onClick={addPay} disabled={pays.length >= 4}>+ Agregar otro medio</button>

          <div style={{ marginTop: 16 }}>
            <div className="totline"><span className="muted">Subtotal a precio efectivo</span><span className="num">{ars(calc.base)}</span></div>
            {discN > 0 && <div className="totline"><span className="muted">Descuento {discN}%</span><span className="num">− {ars(calc.discount)}</span></div>}
            {canSeeFees && <div className="totline"><span className="muted small">Comisión estimada de los medios</span><span className="num small">{ars(calc.fees)}</span></div>}
            <div className="totline big2"><span>Total a cobrar</span><span className="num">{ars(calc.total)}</span></div>
          </div>
          <label className="field" style={{ marginTop: 12 }}>Nota (opcional)<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: retira mañana" maxLength={300} /></label>
          {(err || (cart.length > 0 && problem)) && <p className="err" role="alert" style={{ margin: "10px 0 0" }}>{err || problem}</p>}
          <button className="btn primary" onClick={confirm} disabled={pending} style={{ width: "100%", marginTop: 14, padding: 14, fontSize: 16 }}>{pending ? "Registrando…" : "Confirmar venta"}</button>
        </section>
      </div>
      {done && <DoneDialog done={done} onClose={() => setDone(null)} />}
      {newCust && <CustomerDialog onClose={() => setNewCust(false)} onCreated={(c) => { setCusts((l) => [...l, { ...c, balance: 0 }].sort((a, b) => a.name.localeCompare(b.name, "es"))); setCust(c.id); setNewCust(false); }} />}
    </>
  );
}

function DoneDialog({ done, onClose }: { done: Done; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="glass-dlg" onClose={onClose}>
      <div className="ok-box">
        <div className="tick">✓</div>
        <h2 style={{ margin: "0 0 4px" }}>Venta {done.number} registrada</h2>
        <p className="muted" style={{ margin: "0 0 14px" }}>{done.channel}</p>
        <div className="mid num" style={{ marginBottom: 6 }}>{ars(done.total)}</div>
        <p className="muted small">{done.summary}</p>
        <p className="small muted">El stock se descontó y quedó el movimiento en el historial.</p>
        <a className="btn" style={{ width: "100%", marginTop: 14, display: "block", textAlign: "center" }} target="_blank" rel="noopener noreferrer"
          href={`https://wa.me/?text=${encodeURIComponent(`Compra ${done.number}: ${done.summary}. Total ${ars(done.total)}. ¡Gracias!`)}`}>Compartir por WhatsApp</a>
        <button className="btn primary" style={{ width: "100%", marginTop: 8 }} onClick={() => ref.current?.close()}>Nueva venta</button>
      </div>
    </dialog>
  );
}

function CustomerDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (c: { id: string; name: string }) => void }) {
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
