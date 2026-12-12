"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { parseNum } from "@/lib/number";
import type { getAjustesData } from "./queries";
import * as A from "./actions";
import { Conexion } from "@/modules/conector/conexion-client";

type Data = Awaited<ReturnType<typeof getAjustesData>>;
const TABS = [["general", "General"], ["catalogo", "Catálogo"], ["comisiones", "Comisiones"], ["usuarios", "Usuarios"], ["web", "Conexión web"]] as const;
const ROLE = { OWNER: "Dueña", SELLER: "Vendedora" } as const;

export function AjustesClient({ data, meId }: { data: Data; meId: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("general");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  // Ejecuta una acción de servidor, muestra el resultado y refresca los datos de la pantalla.
  function run(fn: () => Promise<A.Result>, okText: string, after?: () => void) {
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: r.error });
      if (r.ok) { after?.(); router.refresh(); }
    });
  }

  return (
    <>
      <div className="pills" role="tablist" style={{ marginBottom: 14 }}>
        {TABS.map(([k, l]) => (
          <button key={k} className={`pill${tab === k ? " on" : ""}`} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setMsg(null); }}>{l}</button>
        ))}
      </div>
      <section className="glass panel" aria-busy={pending}>
        {tab === "general" && <General data={data.general} run={run} pending={pending} />}
        {tab === "catalogo" && <Catalogo data={data} run={run} pending={pending} />}
        {tab === "web" && <Conexion data={data.conexion} />}
        {tab === "comisiones" && <Comisiones methods={data.methods} run={run} pending={pending} />}
        {tab === "usuarios" && <Usuarios data={data} meId={meId} run={run} pending={pending} />}
        <p className={msg?.ok ? "okmsg" : "err"} role="status" style={{ marginTop: 12, minHeight: 20 }}>{msg?.text}</p>
      </section>
    </>
  );
}

type RunFn = (fn: () => Promise<A.Result>, okText: string, after?: () => void) => void;

function General({ data, run, pending }: { data: Data["general"]; run: RunFn; pending: boolean }) {
  const [f, setF] = useState({ ...data, listSurchargePercent: String(data.listSurchargePercent), lowMarginPercent: String(data.lowMarginPercent), sellerMaxDiscount: String(data.sellerMaxDiscount), defaultMinStock: String(data.defaultMinStock) });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const sur = parseNum(f.listSurchargePercent) ?? 0;
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => A.saveGeneral(f), "Guardado"); }}>
      <h2>General</h2>
      <div className="set-grid">
        <label className="field">Nombre del negocio<input value={f.brandName} onChange={set("brandName")} maxLength={60} /></label>
        <div className="field-row">
          <label className="field">Color principal<input type="color" value={f.primaryColor} onChange={set("primaryColor")} /></label>
          <label className="field">Color de acento<input type="color" value={f.accentColor} onChange={set("accentColor")} /></label>
        </div>
        <label className="field">Recargo de lista (%)<span className="small">Se suma al precio efectivo / transferencia para crédito, cuotas y Mercado Pago.</span>
          <input inputMode="decimal" value={f.listSurchargePercent} onChange={set("listSurchargePercent")} /></label>
        <p className="small" style={{ margin: 0, alignSelf: "center" }}>Ejemplo: un producto de $ 20.000 en efectivo vale <strong>$ {Math.round(20000 * (1 + sur / 100)).toLocaleString("es-AR")}</strong> con tarjeta o Mercado Pago.</p>
        <label className="field">Margen bajo (%)<span className="small">Por debajo de este margen aparece la alerta.</span>
          <input inputMode="decimal" value={f.lowMarginPercent} onChange={set("lowMarginPercent")} /></label>
        <label className="field">Descuento máximo de la vendedora (%)<span className="small">Hasta cuánto puede descontar sin la dueña. 0 = no puede dar descuentos. La dueña no tiene tope.</span>
          <input inputMode="decimal" value={f.sellerMaxDiscount} onChange={set("sellerMaxDiscount")} /></label>
        <label className="field" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><input type="checkbox" checked={f.sellerCanRefund} onChange={(e) => setF({ ...f, sellerCanRefund: e.target.checked })} />
          <span>La vendedora puede devolver dinero<span className="small" style={{ display: "block" }}>Apagado: ante una devolución solo puede dejar saldo a favor o hacer un cambio; el reintegro lo registra la dueña.</span></span></label>
        <label className="field">Stock mínimo general<span className="small">Se usa en productos nuevos; cada variante puede tener el suyo.</span>
          <input inputMode="numeric" value={f.defaultMinStock} onChange={set("defaultMinStock")} /></label>
        <label className="field">Prefijo de SKU (opcional)<span className="small">Solo afecta a SKU nuevos; los existentes no cambian.</span>
          <input value={f.skuPrefix} onChange={set("skuPrefix")} placeholder="Sin prefijo" maxLength={4} /></label>
      </div>
      <div style={{ marginTop: 16 }}><button className="btn primary" disabled={pending}>{pending ? "Guardando…" : "Guardar cambios"}</button></div>
    </form>
  );
}

function Catalogo({ data, run, pending }: { data: Data; run: RunFn; pending: boolean }) {
  const [cat, setCat] = useState(""), [size, setSize] = useState(""), [color, setColor] = useState(""), [hex, setHex] = useState("#cccccc");
  const chip = (k: string, label: string, used: boolean, onDel: () => void, swatch?: string) => (
    <span className="chip" key={k}>{swatch && <i className="sw2" style={{ background: swatch }} />}{label}
      {!used && <button type="button" aria-label={`Quitar ${label}`} disabled={pending} onClick={onDel}>✕</button>}</span>
  );
  const adder = (label: string, value: string, setValue: (v: string) => void, add: () => void) => (
    <form className="field-row" style={{ marginTop: 10, alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); add(); }}>
      <label className="field">{label}<input value={value} onChange={(e) => setValue(e.target.value)} maxLength={40} /></label>
      <button className="btn" disabled={pending || !value.trim()} style={{ flex: "none" }}>Agregar</button>
    </form>
  );
  return (
    <>
      <h2>Catálogo</h2>
      <div className="set-cols">
        <div><h3>Categorías</h3>
          <div className="chips">{data.categories.map((c) => chip(c.id, c.name, c.used, () => run(() => A.deleteCategory(c.id), "Categoría quitada")))}</div>
          {adder("Nueva categoría", cat, setCat, () => run(() => A.addCategory(cat), "Categoría agregada", () => setCat("")))}</div>
        <div><h3>Talles</h3>
          <div className="chips">{data.sizes.map((s) => chip(s.id, s.name, s.used, () => run(() => A.deleteSize(s.id), "Talle quitado")))}</div>
          {adder("Nuevo talle", size, setSize, () => run(() => A.addSize(size), "Talle agregado", () => setSize("")))}</div>
        <div style={{ gridColumn: "1/-1" }}><h3>Colores y su muestra</h3>
          <div className="chips">{data.colors.map((c) => chip(c.id, c.name, c.used, () => run(() => A.deleteColor(c.id), "Color quitado"), c.hex))}</div>
          <form className="field-row" style={{ marginTop: 10, alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); run(() => A.addColor({ name: color, hex }), "Color agregado", () => setColor("")); }}>
            <label className="field">Nuevo color<input value={color} onChange={(e) => setColor(e.target.value)} maxLength={40} /></label>
            <label className="field" style={{ maxWidth: 110 }}>Muestra<input type="color" value={hex} onChange={(e) => setHex(e.target.value)} /></label>
            <button className="btn" disabled={pending || !color.trim()} style={{ flex: "none" }}>Agregar</button>
          </form></div>
      </div>
      <p className="muted small" style={{ margin: "12px 0 0" }}>No se puede quitar lo que ya usa algún producto.</p>
    </>
  );
}

function Usuarios({ data, meId, run, pending }: { data: Data; meId: string; run: RunFn; pending: boolean }) {
  const empty = { name: "", email: "", role: "SELLER", password: "" };
  const [f, setF] = useState(empty);
  const [rp, setRp] = useState({ id: "", password: "" });
  return (
    <>
      <h2>Usuarios y roles</h2>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Nombre</th><th>Email</th><th>Rol</th><th>Estado</th></tr></thead><tbody>
        {data.users.map((u) => (
          <tr key={u.id}>
            <td><strong>{u.name}</strong>{u.id === meId && <span className="muted small"> (vos)</span>}</td><td>{u.email}</td>
            <td><select value={u.role} disabled={u.id === meId || pending} aria-label={`Rol de ${u.name}`} onChange={(e) => run(() => A.setUserRole(u.id, e.target.value), "Rol actualizado")}>
              <option value="OWNER">{ROLE.OWNER}</option><option value="SELLER">{ROLE.SELLER}</option></select></td>
            <td>{u.id === meId ? <span className="tag ok">Activa</span> :
              <button className="btn" disabled={pending} onClick={() => run(() => A.setUserActive(u.id, !u.isActive), u.isActive ? "Usuario desactivado" : "Usuario activado")}>{u.isActive ? "Desactivar" : "Activar"}</button>}</td>
          </tr>))}
      </tbody></table></div>
      <h3 style={{ margin: "18px 0 6px" }}>Crear usuario</h3>
      <p className="muted small" style={{ marginTop: 0 }}>Nadie se registra solo. Elegí una clave inicial de al menos 10 caracteres y pasásela a la persona.</p>
      <form className="set-grid" autoComplete="off" onSubmit={(e) => { e.preventDefault(); run(() => A.createUser(f), "Usuario creado", () => setF(empty)); }}>
        <label className="field">Nombre<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="field">Email<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label className="field">Rol<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="SELLER">{ROLE.SELLER}</option><option value="OWNER">{ROLE.OWNER}</option></select></label>
        <label className="field">Clave inicial<input type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        <div><button className="btn primary" disabled={pending}>Crear usuario</button></div>
      </form>
      <h3 style={{ margin: "18px 0 6px" }}>Restablecer la clave de alguien</h3>
      <p className="muted small" style={{ marginTop: 0 }}>Si una persona olvidó su clave, elegí una nueva y pasásela. Se cierran sus sesiones abiertas y puede cambiarla desde &quot;Mi cuenta&quot;. Si quien la olvidó sos vos y no hay otra dueña, avisá a quien instaló el sistema.</p>
      <form className="set-grid" autoComplete="off" onSubmit={(e) => { e.preventDefault(); run(() => A.resetUserPassword(rp.id, rp.password), "Clave restablecida", () => setRp({ id: "", password: "" })); }}>
        <label className="field">Persona<select value={rp.id} onChange={(e) => setRp({ ...rp, id: e.target.value })}><option value="">Elegí…</option>{data.users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}</select></label>
        <label className="field">Clave nueva<input type="password" autoComplete="new-password" value={rp.password} onChange={(e) => setRp({ ...rp, password: e.target.value })} /></label>
        <div><button className="btn" disabled={pending || !rp.id || !rp.password}>Restablecer clave</button></div>
      </form>
      <p className="muted small" style={{ margin: "14px 0 0" }}>La vendedora vende y consulta stock, clientas, cambios y devoluciones. No ve costos ni ganancias.</p>
    </>
  );
}

function Comisiones({ methods, run, pending }: { methods: Data["methods"]; run: (fn: () => Promise<A.Result>, okText: string, after?: () => void) => void; pending: boolean }) {
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(methods.map((m) => [m.id, String(m.fee)])));
  return (
    <div>
      <p className="muted small" style={{ marginTop: 0 }}>Porcentaje que se queda cada medio de pago de cada cobro (por ejemplo, lo que cobra Mercado Pago). Se descuenta de la ganancia y se usa en la calculadora. Las ventas ya hechas no cambian. Hoy es un porcentaje único por medio: las cuotas con otro costo se prueban en la calculadora.</p>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Medio de pago</th><th>Precio</th><th className="r">Comisión (%)</th><th /></tr></thead><tbody>
        {methods.map((m) => (
          <tr key={m.id}><td>{m.name}</td><td>{m.list ? "Lista" : "Efectivo / transferencia"}</td>
            <td className="r"><input className="cell" inputMode="decimal" aria-label={`Comisión de ${m.name}`} value={vals[m.id] ?? ""} onChange={(e) => setVals({ ...vals, [m.id]: e.target.value })} /></td>
            <td><button className="btn sm" disabled={pending} onClick={() => run(() => A.setPaymentFee(m.id, parseNum(vals[m.id]) ?? NaN), `Comisión de ${m.name} guardada`)}>Guardar</button></td></tr>))}
      </tbody></table></div>
    </div>
  );
}
