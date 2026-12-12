"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ars } from "@/lib/money";
import { parseNum } from "@/lib/number";
import { listPrice } from "@/lib/money";
import { applyPrice, searchForCalc, type CalcVariant } from "./actions";
import { breakEven, marginFor, priceFor, roundTo } from "./calc";

type Method = { id: string; name: string; list: boolean; fee: number };
const pct = (n: number) => `${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })} %`;

export function CalculadoraClient({ surcharge, rounding, lowMargin, methods }: { surcharge: number; rounding: number; lowMargin: number; methods: Method[] }) {
  const router = useRouter();
  const feeOf = (list: boolean) => Math.max(0, ...methods.filter((m) => m.list === list).map((m) => m.fee));
  const [mode, setMode] = useState<"direct" | "inverse">("direct");
  const [cost, setCost] = useState(""), [margin, setMargin] = useState(String(lowMargin)), [price, setPrice] = useState("");
  const [feeCash, setFeeCash] = useState(String(feeOf(false))), [feeList, setFeeList] = useState(String(feeOf(true)));
  const [q, setQ] = useState(""), [hits, setHits] = useState<CalcVariant[]>([]), [picked, setPicked] = useState<CalcVariant | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [pending, start] = useTransition();

  useEffect(() => {
    if (!q.trim()) return;
    let off = false;
    const t = setTimeout(() => { searchForCalc(q).then((r) => { if (!off) setHits(r); }); }, 250);
    return () => { off = true; clearTimeout(t); };
  }, [q]);

  const pick = (v: CalcVariant) => {
    setPicked(v); setQ(""); setHits([]); setMsg(null);
    if (v.cost != null) setCost(String(v.cost)); else setCost("");
    setPrice(String(v.cash));
  };
  const c = parseNum(cost) ?? 0, mg = parseNum(margin) ?? 0, fc = parseNum(feeCash) ?? 0, fl = parseNum(feeList) ?? 0;
  const surch = picked?.noSurcharge ? 0 : surcharge;

  // Modo directo: el precio sale del costo y el margen. Modo inverso: el margen sale del precio.
  const cash = mode === "direct" ? priceFor(c, fc, mg) : parseNum(price);
  const cashR = cash == null ? null : roundTo(cash, rounding);
  const list = cashR == null ? null : surch ? listPrice(cashR, surch, rounding) : cashR;
  const mCash = cashR == null ? null : marginFor(c, cashR, fc), mList = list == null ? null : marginFor(c, list, picked?.noSurcharge ? fc : fl);
  const be = breakEven(c, fc);

  const apply = () => {
    if (!picked || cashR == null) return;
    if (!confirm(`¿Cambiar el precio de "${picked.name}"?\n\nPasa de ${ars(Number(picked.cash))} a ${ars(cashR)} (efectivo/transferencia) para todas las variantes que usan el precio del producto. Si el producto está en la web, el cambio se envía.`)) return;
    start(async () => {
      const r = await applyPrice({ productId: picked.productId, cashPrice: cashR, confirmed: true });
      setMsg(r.ok ? { ok: true, text: "Precio actualizado." } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });
  };

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <section className="glass panel">
        <label className="field">Cargar el costo de un producto (opcional)<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscá por nombre, SKU, talle o color" /></label>
        {q.trim() && hits.length > 0 && <div className="glass" style={{ maxHeight: 200, overflowY: "auto", padding: 6, marginTop: 6 }}>
          {hits.map((v) => <button key={v.id} type="button" className="btn sm" style={{ display: "block", width: "100%", textAlign: "left", marginBottom: 4 }} onClick={() => pick(v)}>{v.name} · {v.size} · {v.color ?? "sin color"} <span className="muted small">{v.cost == null ? "sin costo" : `costo ${ars(v.cost)} (${v.costKind})`} · precio {ars(v.cash)}</span></button>)}
        </div>}
        {picked && <p className="small" style={{ marginBottom: 0 }}>Producto elegido: <b>{picked.name}</b> {picked.cost == null ? <span className="tag warn">sin costo cargado: poné uno a mano o cargalo en Compras y costos</span> : <span className="muted">(costo de {picked.costKind})</span>}</p>}
      </section>

      <section className="glass panel">
        <div className="pills" role="tablist" style={{ marginBottom: 12 }}>
          <button className={`pill${mode === "direct" ? " on" : ""}`} role="tab" aria-selected={mode === "direct"} onClick={() => setMode("direct")}>Quiero ganar un % → calcular precio</button>
          <button className={`pill${mode === "inverse" ? " on" : ""}`} role="tab" aria-selected={mode === "inverse"} onClick={() => setMode("inverse")}>Tengo un precio → ver cuánto gano</button>
        </div>
        <div className="field-row">
          <label className="field">Costo de reposición<input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="$" /></label>
          {mode === "direct"
            ? <label className="field">Margen que quiero (%)<input inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} /></label>
            : <label className="field">Precio efectivo/transferencia<input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="$" /></label>}
          <label className="field">Comisión efectivo/transf. (%)<input inputMode="decimal" value={feeCash} onChange={(e) => setFeeCash(e.target.value)} /></label>
          <label className="field">Comisión tarjeta/MP (%)<input inputMode="decimal" value={feeList} onChange={(e) => setFeeList(e.target.value)} /></label>
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>Las comisiones se toman de Ajustes › Comisiones; podés probar otros valores acá, por ejemplo para cuotas.</p>
      </section>

      <section className="glass panel" aria-live="polite">
        {c <= 0 ? <p className="muted" style={{ margin: 0 }}>Poné el costo para calcular.</p> : cashR == null ? <p className="err" style={{ margin: 0 }}>Con esos porcentajes no hay precio posible: los cargos y el margen suman 100 % o más.</p> : (
          <>
            <div className="kpis" style={{ marginBottom: 10 }}>
              <div className="kpi"><div className="eyebrow">Efectivo / transferencia</div><div className="mid">{ars(cashR)}</div><div className="muted small">Margen {mCash == null ? "—" : pct(mCash)}</div></div>
              <div className="kpi"><div className="eyebrow">Lista (tarjeta, cuotas, MP)</div><div className="mid">{ars(list ?? 0)}</div><div className="muted small">Margen {mList == null ? "—" : pct(mList)}{picked?.noSurcharge ? " · sin recargo (Sale)" : ""}</div></div>
              <div className="kpi"><div className="eyebrow">Mínimo sin perder</div><div className="mid">{be == null ? "—" : ars(be)}</div><div className="muted small">margen 0 %</div></div>
            </div>
            {mCash != null && mCash < 0 && <p className="err" role="alert">Con ese precio perdés plata: queda por debajo del costo más la comisión.</p>}
            {mCash != null && mCash >= 0 && mCash < lowMargin && <p className="small" style={{ color: "var(--warn)" }}>El margen queda por debajo del {pct(lowMargin)} que tenés como aviso de margen bajo.</p>}
            {picked && <button className="btn primary" disabled={pending} onClick={apply}>Usar este precio en “{picked.name}”…</button>}
            <p className="muted small" style={{ marginBottom: 0 }}>El precio solo cambia si confirmás; la calculadora nunca modifica precios sola.</p>
          </>)}
        <p className={msg?.ok ? "okmsg" : "err"} role="status">{msg?.text}</p>
      </section>
    </div>
  );
}
