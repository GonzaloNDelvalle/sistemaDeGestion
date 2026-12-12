"use client";
import { useState } from "react";
import { ars, listPrice } from "@/lib/money";
import { parseNum } from "@/lib/number";
import { marginFor, priceFor, roundTo } from "@/modules/calculadora/calc";

const pct = (n: number | null) => (n == null ? "—" : `${n.toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`);

/** Calculadora rápida: costo y margen → precio, o precio → margen. No cambia ningún precio (eso se hace desde la versión completa). */
export function CalcularMobile({ surcharge, rounding, lowMargin, feeCash, feeList }: { surcharge: number; rounding: number; lowMargin: number; feeCash: number; feeList: number }) {
  const [mode, setMode] = useState<"price" | "margin">("price");
  const [cost, setCost] = useState(""), [margin, setMargin] = useState(String(lowMargin)), [price, setPrice] = useState("");
  const c = parseNum(cost) ?? 0, mg = parseNum(margin) ?? 0;
  const cash = mode === "price" ? priceFor(c, feeCash, mg) : parseNum(price);
  const cashR = cash == null || cash <= 0 ? null : roundTo(cash, rounding);
  const list = cashR == null ? null : listPrice(cashR, surcharge, rounding);
  const mCash = cashR == null ? null : marginFor(c, cashR, feeCash), mList = list == null ? null : marginFor(c, list, feeList);
  const loss = mCash != null && mCash < 0;
  return (
    <main className="mx-main">
      <h1>Calcular precio</h1>
      <div className="mx-seg" role="group" aria-label="Modo">
        <button className={mode === "price" ? "on" : ""} aria-pressed={mode === "price"} onClick={() => setMode("price")}>Quiero ganar un %</button>
        <button className={mode === "margin" ? "on" : ""} aria-pressed={mode === "margin"} onClick={() => setMode("margin")}>Tengo un precio</button>
      </div>
      <section className="mx-card" style={{ display: "grid", gap: 14 }}>
        <label className="mx-field">Costo de la prenda<input className="mx-input" inputMode="decimal" placeholder="$" value={cost} onChange={(e) => setCost(e.target.value)} /></label>
        {mode === "price" ? (
          <div className="mx-field">Margen que querés
            <input className="mx-input" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} />
            <div className="mx-chips" style={{ margin: 0, padding: 0 }}>{[30, 40, 50, 60].map((m) => <button key={m} className={`mx-chip${mg === m ? " on" : ""}`} onClick={() => setMargin(String(m))}>{m}%</button>)}</div>
          </div>
        ) : <label className="mx-field">Precio efectivo / transferencia<input className="mx-input" inputMode="decimal" placeholder="$" value={price} onChange={(e) => setPrice(e.target.value)} /></label>}
      </section>

      {c <= 0 ? <p className="mx-empty">Poné el costo para ver los precios.</p> : cashR == null ? <p className="mx-err">Con esos porcentajes no hay precio posible.</p> : (
        <>
          <section className="mx-hero">
            <div className="eyebrow">Efectivo / transferencia</div>
            <div className="big num">{ars(cashR)}</div>
            <div className="sub"><span className="pill-d">Margen {pct(mCash)}</span>{feeCash > 0 ? `comisión ${feeCash}%` : "sin comisión"}</div>
          </section>
          <div className="mx-kpis">
            <div className="mx-card sm mx-kpi"><div className="l">Lista (tarjeta, MP)</div><div className="v num">{ars(list ?? 0)}</div><div className="muted small">margen {pct(mList)}</div></div>
            <div className="mx-card sm mx-kpi"><div className="l">Mínimo sin perder</div><div className="v num">{feeCash < 100 ? ars(c / (1 - feeCash / 100)) : "—"}</div><div className="muted small">margen 0%</div></div>
          </div>
          {loss && <p className="mx-err" role="alert">Con ese precio perdés plata: queda por debajo del costo.</p>}
          {!loss && mCash != null && mCash < lowMargin && <p className="small" style={{ color: "var(--warn)", margin: 0 }}>El margen queda por debajo del {pct(lowMargin)} de aviso.</p>}
          <p className="muted small" style={{ margin: 0, textAlign: "center" }}>Para cambiar el precio de un producto usá la versión completa.</p>
        </>
      )}
    </main>
  );
}
