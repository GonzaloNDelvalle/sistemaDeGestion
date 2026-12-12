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

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="ajx-row">
      <span className="ajx-txt"><span className="ajx-label">{label}</span>{hint && <span className="ajx-hint">{hint}</span>}</span>
      <span className="ajx-ctl">{children}</span>
    </label>
  );
}

function Card({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="ajx-card">
      <header className="ajx-card-h"><h3>{title}</h3>{desc && <p>{desc}</p>}</header>
      <div className="ajx-card-b">{children}</div>
    </section>
  );
}

function Suffix({ unit, children }: { unit: string; children: React.ReactNode }) {
  return <span className="ajx-suffix">{children}<span aria-hidden="true">{unit}</span></span>;
}

function General({ data, run, pending }: { data: Data["general"]; run: RunFn; pending: boolean }) {
  const [f, setF] = useState({ ...data, listSurchargePercent: String(data.listSurchargePercent), lowMarginPercent: String(data.lowMarginPercent), sellerMaxDiscount: String(data.sellerMaxDiscount), defaultMinStock: String(data.defaultMinStock) });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const sur = parseNum(f.listSurchargePercent) ?? 0;
  return (
    <form className="ajx" onSubmit={(e) => { e.preventDefault(); run(() => A.saveGeneral(f), "Cambios guardados"); }}>
      <header className="ajx-head"><h2>General</h2><p>Marca, precios y permisos del sistema.</p></header>

      <Card title="Marca" desc="Cómo se ve el sistema.">
        <Row label="Nombre del negocio"><input value={f.brandName} onChange={set("brandName")} maxLength={60} /></Row>
        <Row label="Color principal" hint="Barra, botones y menú."><span className="ajx-color"><input type="color" value={f.primaryColor} onChange={set("primaryColor")} /><code>{f.primaryColor}</code></span></Row>
        <Row label="Color de acento" hint="Detalles y resaltados."><span className="ajx-color"><input type="color" value={f.accentColor} onChange={set("accentColor")} /><code>{f.accentColor}</code></span></Row>
      </Card>

      <Card title="Precios" desc="Cómo se calculan los precios de lista y cuándo avisar.">
        <Row label="Recargo de lista" hint="Se suma al precio efectivo/transferencia en crédito, cuotas y Mercado Pago.">
          <Suffix unit="%"><input inputMode="decimal" value={f.listSurchargePercent} onChange={set("listSurchargePercent")} /></Suffix></Row>
        <p className="ajx-example">Un producto de <b>$ 20.000</b> en efectivo vale <b>$ {Math.round(20000 * (1 + sur / 100)).toLocaleString("es-AR")}</b> con tarjeta o Mercado Pago.</p>
        <Row label="Margen bajo" hint="Por debajo de este margen aparece la alerta.">
          <Suffix unit="%"><input inputMode="decimal" value={f.lowMarginPercent} onChange={set("lowMarginPercent")} /></Suffix></Row>
      </Card>

      <Card title="Vendedora" desc="Qué puede hacer sin la dueña.">
        <Row label="Descuento máximo" hint="0 = no puede dar descuentos. La dueña no tiene tope.">
          <Suffix unit="%"><input inputMode="decimal" value={f.sellerMaxDiscount} onChange={set("sellerMaxDiscount")} /></Suffix></Row>
        <Row label="Puede devolver dinero" hint="Apagado: en una devolución solo deja saldo a favor o hace un cambio; el reintegro lo registra la dueña.">
          <span className="ajx-switch"><input type="checkbox" role="switch" checked={f.sellerCanRefund} onChange={(e) => setF({ ...f, sellerCanRefund: e.target.checked })} /><i aria-hidden="true" /></span></Row>
      </Card>

      <Card title="Stock y SKU">
        <Row label="Stock mínimo general" hint="Se usa en productos nuevos; cada variante puede tener el suyo.">
          <Suffix unit="u."><input inputMode="numeric" value={f.defaultMinStock} onChange={set("defaultMinStock")} /></Suffix></Row>
        <Row label="Prefijo de SKU" hint="Opcional. Solo afecta a los SKU nuevos.">
          <input value={f.skuPrefix} onChange={set("skuPrefix")} placeholder="Sin prefijo" maxLength={4} /></Row>
      </Card>

      <div className="ajx-bar"><button className="btn primary" disabled={pending}>{pending ? "Guardando…" : "Guardar cambios"}</button></div>
    </form>
  );
}

function Catalogo({ data, run, pending }: { data: Data; run: RunFn; pending: boolean }) {
  const [cat, setCat] = useState(""), [size, setSize] = useState(""), [color, setColor] = useState(""), [hex, setHex] = useState("#cccccc");
  const chip = (k: string, label: string, used: boolean, onDel: () => void, swatch?: string) => (
    <span className="chip" key={k} title={used ? "En uso: no se puede quitar" : undefined}>{swatch && <i className="sw2" style={{ background: swatch }} />}{label}
      {!used && <button type="button" aria-label={`Quitar ${label}`} disabled={pending} onClick={onDel}>✕</button>}</span>
  );
  const adder = (label: string, value: string, setValue: (v: string) => void, add: () => void, lead?: React.ReactNode) => (
    <form className="ajx-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
      {lead}
      <input aria-label={label} placeholder={label} value={value} onChange={(e) => setValue(e.target.value)} maxLength={40} />
      <button className="btn primary sm" disabled={pending || !value.trim()}>Agregar</button>
    </form>
  );
  return (
    <div className="ajx">
      <header className="ajx-head"><h2>Catálogo</h2><p>Las categorías, talles y colores que se usan al cargar productos. No se puede quitar lo que ya usa algún producto.</p></header>
      <Card title={`Categorías · ${data.categories.length}`}>
        <div className="chips">{data.categories.map((c) => chip(c.id, c.name, c.used, () => run(() => A.deleteCategory(c.id), "Categoría quitada")))}</div>
        {adder("Nueva categoría", cat, setCat, () => run(() => A.addCategory(cat), "Categoría agregada", () => setCat("")))}
      </Card>
      <Card title={`Talles · ${data.sizes.length}`}>
        <div className="chips">{data.sizes.map((s) => chip(s.id, s.name, s.used, () => run(() => A.deleteSize(s.id), "Talle quitado")))}</div>
        {adder("Nuevo talle", size, setSize, () => run(() => A.addSize(size), "Talle agregado", () => setSize("")))}
      </Card>
      <Card title={`Colores · ${data.colors.length}`} desc="Cada color tiene una muestra para reconocerlo de un vistazo.">
        <div className="chips">{data.colors.map((c) => chip(c.id, c.name, c.used, () => run(() => A.deleteColor(c.id), "Color quitado"), c.hex))}</div>
        {adder("Nuevo color", color, setColor, () => run(() => A.addColor({ name: color, hex }), "Color agregado", () => setColor("")),
          <input type="color" aria-label="Muestra del color" className="ajx-swatch" value={hex} onChange={(e) => setHex(e.target.value)} />)}
      </Card>
    </div>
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
