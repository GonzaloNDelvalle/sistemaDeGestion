"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { ars, cashDiscountFromSurcharge, fmtPercent, listPrice } from "@/lib/money";
import { confirmSale } from "@/modules/ventas/actions";
import { calcSale } from "@/modules/ventas/pricing";
import type { SaleChannel, SaleMethod, SaleVariant } from "@/modules/ventas/queries";
import { useVariantSearch } from "@/modules/ventas/use-variant-search";
import { Icon, Sheet } from "./ui";

type Done = { number: string; total: number };

/** Venta rápida para el celular: un medio de pago, sin descuentos ni clienta (eso está en la versión completa). */
export function VentaMobile({ variants, categories, methods, channels, surcharge }: { variants: SaleVariant[]; categories: { id: string; label: string }[]; methods: SaleMethod[]; channels: SaleChannel[]; surcharge: number }) {
  const router = useRouter();
  const { q, setQ, cat, setCat, hits, loading, byId } = useVariantSearch(variants);
  const [cart, setCart] = useState<{ id: string; q: number }[]>([]);
  const [ch, setCh] = useState(channels[0]?.id ?? ""), [method, setMethod] = useState("");
  const [prod, setProd] = useState<string | null>(null), [cartOpen, setCartOpen] = useState(false);
  const [err, setErr] = useState(""), [done, setDone] = useState<Done | null>(null), [pending, start] = useTransition();
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const channel = channels.find((c) => c.id === ch);
  const avail = methods.filter((m) => !m.isStoreCredit && !(m.onlyStore && channel?.kind !== "STORE"));
  const methodId = avail.some((m) => m.id === method) ? method : avail[0]?.id ?? "";
  const searching = !!(q.trim() || cat);

  const groups = useMemo(() => {
    const m = new Map<string, SaleVariant[]>();
    for (const v of hits) m.set(v.name, [...(m.get(v.name) ?? []), v]);
    return [...m.entries()];
  }, [hits]);

  const inCart = (id: string) => cart.find((l) => l.id === id)?.q ?? 0;
  const setQty = (id: string, q2: number) => {
    const v = byId.get(id); if (!v) return;
    const n = Math.max(0, Math.min(v.stock, q2));
    setErr(""); setCart((c) => (n === 0 ? c.filter((l) => l.id !== id) : c.some((l) => l.id === id) ? c.map((l) => (l.id === id ? { ...l, q: n } : l)) : [...c, { id, q: n }]));
  };
  const lines = cart.flatMap((l) => { const v = byId.get(l.id); return v ? [{ v, q: l.q }] : []; });
  const units = cart.reduce((a, l) => a + l.q, 0);

  const calc = calcSale({
    lines: lines.map((l) => ({ cash: l.v.cash, qty: l.q, noSurcharge: l.v.noSurcharge })),
    discountPercent: 0, payments: [{ methodId, part: null }],
    methods: new Map(methods.map((m) => [m.id, { id: m.id, list: m.list, feePercent: m.feePercent }])), surchargePercent: surcharge,
  });

  const confirm = () => {
    setErr("");
    start(async () => {
      const r = await confirmSale({
        requestId, channelId: ch, customerId: null, lines: cart.map((l) => ({ variantId: l.id, qty: l.q })),
        discountPercent: 0, discountReason: null, notes: null, payments: [{ methodId, part: null }], expectedTotal: calc.total,
      });
      if (!r.ok) { setErr(r.error); router.refresh(); return; }
      setDone({ number: r.number, total: r.total }); setCart([]); setRequestId(crypto.randomUUID()); router.refresh();
    });
  };
  const closeDone = () => { setDone(null); setCartOpen(false); setQ(""); setCat(""); };

  if (channels.length === 0) return <main className="mx-main"><p className="mx-empty">No hay canales de venta activos.</p></main>;
  const group = prod ? groups.find(([n]) => n === prod)?.[1] ?? [] : [];

  return (
    <main className="mx-main">
      <h1>Nueva venta</h1>
      {channels.length > 1 && <div className="mx-seg" role="group" aria-label="Canal">{channels.map((c) => <button key={c.id} className={ch === c.id ? "on" : ""} aria-pressed={ch === c.id} onClick={() => setCh(c.id)}>{c.name}</button>)}</div>}
      <div className="mx-search"><Icon name="search" size={20} /><input className="mx-input" type="search" inputMode="search" autoComplete="off" placeholder="Buscar prenda, talle o color" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar prenda" /></div>
      <div className="mx-chips" role="group" aria-label="Categoría">
        <button className={`mx-chip${!cat ? " on" : ""}`} aria-pressed={!cat} onClick={() => setCat("")}>Todas</button>
        {categories.map((c) => <button key={c.id} className={`mx-chip${cat === c.id ? " on" : ""}`} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>)}
      </div>

      {!searching ? (
        <div className="mx-card mx-empty"><Icon name="search" size={30} /><p style={{ margin: "8px 0 0" }}>Buscá una prenda o elegí una categoría para empezar.</p></div>
      ) : groups.length === 0 ? <p className="mx-empty">{loading ? "Buscando…" : "Sin resultados."}</p> : (
        <div className="mx-pgrid">
          {groups.map(([name, vs], i) => {
            const total = vs.reduce((a, v) => a + v.stock, 0), min = Math.min(...vs.map((v) => v.cash)), n = vs.reduce((a, v) => a + inCart(v.id), 0);
            const colors = [...new Set(vs.map((v) => v.hex).filter(Boolean))].slice(0, 5) as string[];
            return (
              <button key={name} className={`mx-pcard${total <= 0 ? " off" : ""}`} style={{ animationDelay: `${Math.min(i, 8) * 25}ms` }} onClick={() => setProd(name)}>
                {n > 0 && <span className="badge">{n}</span>}
                <strong>{name}</strong>
                <span className="dots">{colors.map((c) => <i key={c} style={{ background: c }} />)}</span>
                <span><strong className="num">{ars(min)}</strong><br /><span className="muted small">{total > 0 ? `${total} en stock` : "sin stock"}</span></span>
              </button>);
          })}
        </div>
      )}

      {cart.length > 0 && (
        <div className="mx-cartbar"><button className="mx-btn primary" onClick={() => setCartOpen(true)}>Ver venta · {units} · {ars(calc.total)}</button></div>
      )}

      <Sheet open={!!prod && !cartOpen} onClose={() => setProd(null)}>
        <h3>{prod}</h3><p className="muted small" style={{ margin: "-6px 0 0" }}>Elegí talle y color, y la cantidad.</p>
        <div>
          {group.map((v) => { const n = inCart(v.id); return (
            <div className="mx-vrow" key={v.id}>
              <div className="t"><strong>{v.hex && <i className="mx-sw" style={{ background: v.hex }} />}{v.size}{v.color ? ` · ${v.color}` : ""}</strong><span className="muted small" style={{ display: "block" }}>{ars(v.cash)} · lista {ars(v.noSurcharge ? v.cash : listPrice(v.cash, surcharge))} · {v.stock > 0 ? `quedan ${v.stock}` : "sin stock"}</span></div>
              <div className="mx-qty"><button onClick={() => setQty(v.id, n - 1)} disabled={n <= 0} aria-label="Menos">−</button><b className="num">{n}</b><button onClick={() => setQty(v.id, n + 1)} disabled={n >= v.stock} aria-label="Más">+</button></div>
            </div>); })}
        </div>
        <button className="mx-btn primary" onClick={() => setProd(null)}>Listo</button>
      </Sheet>

      <Sheet open={cartOpen} onClose={() => (done ? closeDone() : setCartOpen(false))}>
        {done ? (
          <div className="mx-done">
            <span className="mx-tick"><Icon name="check" size={32} /></span>
            <h3>¡Venta registrada!</h3>
            <div className="muted">{done.number}</div>
            <strong className="num" style={{ fontSize: 32, letterSpacing: "-.02em" }}>{ars(done.total)}</strong>
            <button className="mx-btn primary" style={{ marginTop: 10 }} onClick={closeDone}>Nueva venta</button>
          </div>
        ) : (
          <>
            <h3>Tu venta</h3>
            <div>
              {lines.map(({ v, q: n }) => (
                <div className="mx-vrow" key={v.id}>
                  <div className="t"><strong>{v.name}</strong><span className="muted small" style={{ display: "block" }}>{v.size}{v.color ? ` · ${v.color}` : ""} · {ars(v.cash)}</span></div>
                  <div className="mx-qty"><button onClick={() => setQty(v.id, n - 1)} aria-label="Menos">−</button><b className="num">{n}</b><button onClick={() => setQty(v.id, n + 1)} disabled={n >= v.stock} aria-label="Más">+</button></div>
                </div>))}
            </div>
            <div><div className="mx-field" style={{ marginBottom: 8 }}>Medio de pago</div>
              <div className="mx-chips" role="group" aria-label="Medio de pago" style={{ flexWrap: "wrap", overflow: "visible", margin: 0, padding: 0 }}>
                {avail.map((m) => <button key={m.id} className={`mx-chip${methodId === m.id ? " on" : ""}`} aria-pressed={methodId === m.id} onClick={() => setMethod(m.id)}>{m.name}</button>)}
              </div>
              {methods.find((m) => m.id === methodId)?.list && calc.total > calc.base && <p className="muted small" style={{ margin: "8px 0 0" }}>Incluye el precio de lista (efectivo {fmtPercent(cashDiscountFromSurcharge(surcharge))} menos).</p>}
            </div>
            <div className="mx-total"><span className="muted">Total a cobrar</span><strong className="num">{ars(calc.total)}</strong></div>
            {err && <p className="mx-err" role="alert">{err}</p>}
            <button className="mx-btn primary" disabled={pending || !cart.length || !methodId} onClick={confirm}>{pending ? "Registrando…" : "Confirmar venta"}</button>
            <p className="muted small" style={{ margin: 0, textAlign: "center" }}>Descuentos, mezcla de medios y clientas: en la versión completa.</p>
          </>
        )}
      </Sheet>
    </main>
  );
}
