"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { fmtAR } from "@/lib/dates";
import * as A from "./actions";
import type { ConexionData } from "./queries";

const STATUS: Record<string, [string, string]> = { OK: ["Conectada", "ok"], ERROR: ["Con problemas", "bad"], UNKNOWN: ["Sin probar", ""] };
const EV: Record<string, string> = { "stock.take": "Venta (stock)", "stock.adjust": "Ajuste de stock", "product.upsert": "Producto", "order.paid": "Orden pagada", "order.refunded": "Reintegro", "order.paid_without_stock": "Pago sin stock" };

export function Conexion({ data }: { data: ConexionData }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [f, setF] = useState({ type: data.type as "OL" | "NONE", baseUrl: data.baseUrl, isEnabled: data.isEnabled });
  const run = (fn: () => Promise<A.Result>) => start(async () => {
    const r = await fn();
    setMsg(r.ok ? { ok: true, text: r.message ?? "Listo" } : { ok: false, text: r.error });
    router.refresh();
  });
  const [st, tone] = STATUS[data.status] ?? STATUS.UNKNOWN;
  const d = data.run?.detail;

  return (
    <div style={{ display: "grid", gap: 22 }}>
      <div>
        <h3 style={{ margin: "0 0 6px" }}>Web conectada <span className={`tag ${tone}`}>{data.isEnabled ? st : "Apagada"}</span></h3>
        <p className="muted small" style={{ marginTop: 0 }}>El sistema manda el catálogo, los precios y el stock; la web avisa cuando entra una venta. El vínculo es por SKU.</p>
        <form className="set-grid" onSubmit={(e) => { e.preventDefault(); run(() => A.saveConnection(f)); }}>
          <label className="field">Tipo<select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as "OL" | "NONE" })}><option value="NONE">Sin web</option><option value="OL">Tienda OL</option></select></label>
          <label className="field">Dirección de la web<input value={f.baseUrl} onChange={(e) => setF({ ...f, baseUrl: e.target.value })} placeholder="https://mitienda.com" disabled={f.type === "NONE"} /></label>
          <label className="field" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><input type="checkbox" checked={f.isEnabled} disabled={f.type === "NONE"} onChange={(e) => setF({ ...f, isEnabled: e.target.checked })} /> Conexión activa</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn primary" disabled={pending}>Guardar</button>
            <button type="button" className="btn" disabled={pending || !data.isEnabled} onClick={() => run(A.testConnection)}>Probar conexión</button>
          </div>
        </form>
        <p className="small" style={{ margin: "8px 0 0" }}>Clave compartida (<code>CONNECTOR_SECRET</code>): {data.secretSet ? <span className="tag ok">cargada en el servidor</span> : <span className="tag warn">falta cargarla en el servidor (32 caracteres o más)</span>}</p>
        {data.lastCheckAt && <p className="muted small" style={{ margin: "4px 0 0" }}>Última prueba: {fmtAR(data.lastCheckAt)}{data.lastError ? ` · ${data.lastError}` : ""}</p>}
      </div>

      {data.isEnabled && <>
        <div>
          <h3 style={{ margin: "0 0 6px" }}>Catálogo en la web</h3>
          <p className="small" style={{ margin: "0 0 8px" }}>{data.linked} variantes ya están en la web · {data.toSync} productos se sincronizan · {data.pendingCount} envíos en cola.</p>
          <p className="muted small" style={{ marginTop: 0 }}>Los productos nuevos llegan a la web como borrador, sin fotos ni textos: los publicás allá. Después de subirlos, el stock viaja solo.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn" disabled={pending} onClick={() => run(A.publishCatalogAction)}>Subir el catálogo a la web</button>
            <button className="btn" disabled={pending} onClick={() => run(A.dispatchNowAction)}>Enviar lo pendiente ahora</button>
          </div>
        </div>

        <div>
          <h3 style={{ margin: "0 0 6px" }}>Formas de pago de la web</h3>
          <p className="muted small" style={{ marginTop: 0 }}>Decí a qué medio del sistema equivale cada forma de pago de la web, así las comisiones y los reportes salen bien.</p>
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>En la web</th><th>En el sistema</th></tr></thead><tbody>
            {data.payments.map((p) => (
              <tr key={p.key}><td>{p.label}</td><td>
                <select aria-label={`Equivalencia de ${p.label}`} value={p.methodId} disabled={pending} onChange={(e) => run(() => A.savePaymentMap(p.key, e.target.value || null))}>
                  <option value="">Sin equivalencia</option>{data.methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select></td></tr>))}
          </tbody></table></div>
        </div>

        <div>
          <h3 style={{ margin: "0 0 6px" }}>Para revisar {data.events.length + data.reviewSales.length > 0 && <span className="tag warn">{data.events.length + data.reviewSales.length}</span>}</h3>
          {data.events.length + data.reviewSales.length === 0 && <p className="muted small">Nada pendiente de revisar.</p>}
          {data.reviewSales.length > 0 && <ul className="rows">{data.reviewSales.map((s) => (
            <li key={s.id}><span><strong>{s.number}</strong> <span className="sub">{s.note ?? "Para revisar"}</span></span><button className="btn sm" disabled={pending} onClick={() => run(() => A.resolveSaleReview(s.id))}>Ya lo revisé</button></li>))}</ul>}
          {data.events.length > 0 && <ul className="rows" style={{ marginTop: 8 }}>{data.events.map((e) => (
            <li key={e.id}><span>{EV[e.type] ?? e.type} <span className="tag">{e.status === "FAILED" ? "Falló" : "Revisar"}</span> <span className="sub">{fmtAR(e.at)} · {e.dir === "OUT" ? "al enviar" : "al recibir"} · {e.error ?? "sin detalle"}</span></span>
              <span style={{ display: "flex", gap: 6 }}>{e.dir === "OUT" && <button className="btn sm" disabled={pending} onClick={() => run(() => A.retryEvent(e.id))}>Reintentar</button>}<button className="btn sm" disabled={pending} onClick={() => run(() => A.resolveEvent(e.id))}>Resuelto</button></span></li>))}</ul>}
        </div>

        <div>
          <h3 style={{ margin: "0 0 6px" }}>Control diario</h3>
          <p className="muted small" style={{ marginTop: 0 }}>Compara el stock del sistema con el de la web, busca órdenes pagadas que no llegaron y cuenta los envíos fallidos. No corrige nada solo. Corre una vez por día.</p>
          {data.run ? <p className="small" style={{ margin: "0 0 6px" }}>Último control: {fmtAR(data.run.at)} · <span className={`tag ${data.run.status === "OK" ? "ok" : data.run.status === "ERROR" ? "bad" : "warn"}`}>{data.run.status === "OK" ? "Todo coincide" : data.run.status === "ERROR" ? "No se pudo completar" : `${data.run.diffCount} diferencias`}</span></p> : <p className="muted small">Todavía no se hizo ningún control.</p>}
          {d?.error && <p className="err small">{d.error}</p>}
          {d && d.stockDiffs.length > 0 && <div className="tbl-wrap"><table className="tbl"><thead><tr><th>SKU</th><th className="r">Sistema</th><th className="r">Web</th><th /></tr></thead><tbody>{d.stockDiffs.slice(0, 30).map((x) => <tr key={x.sku}><td>{x.sku}</td><td className="r">{x.system}</td><td className="r">{x.web}</td><td className="small muted">{x.pending ? "hay envíos en cola" : ""}</td></tr>)}</tbody></table></div>}
          {d && d.missingInWeb.length > 0 && <p className="small">Están en el sistema pero no en la web: {d.missingInWeb.slice(0, 10).join(", ")}{d.missingInWeb.length > 10 ? "…" : ""}</p>}
          {d && d.unknownInSystem.length > 0 && <p className="small">Están en la web pero no en el sistema: {d.unknownInSystem.slice(0, 10).join(", ")}{d.unknownInSystem.length > 10 ? "…" : ""}</p>}
          {d && d.ordersWithoutSale.length > 0 && <p className="small">Órdenes pagadas sin venta en el sistema: {d.ordersWithoutSale.map((o) => `#${o.number}`).join(", ")}.</p>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <button className="btn" disabled={pending} onClick={() => run(A.runReconciliationAction)}>Controlar ahora</button>
            {d && d.ordersWithoutSale.length > 0 && <button className="btn" disabled={pending} onClick={() => run(A.recoverOrdersAction)}>Traer las órdenes que faltan</button>}
          </div>
        </div>
      </>}
      <p className={msg?.ok ? "okmsg" : "err"} role="status" style={{ minHeight: 20, margin: 0 }}>{msg?.text}</p>
    </div>
  );
}
