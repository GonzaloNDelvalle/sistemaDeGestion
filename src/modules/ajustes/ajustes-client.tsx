"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { parseNum } from "@/lib/number";
import { ars, cashDiscountFromSurcharge, listPrice, surchargeForCashDiscount } from "@/lib/money";
import type { getAjustesData } from "./queries";
import * as A from "./actions";
import { Conexion } from "@/modules/conector/conexion-client";
import * as AV from "@/modules/avisos/actions";
import { PushToggle } from "@/modules/avisos/push-toggle";

type Data = Awaited<ReturnType<typeof getAjustesData>>;
const TABS = [["general", "General"], ["catalogo", "Catálogo"], ["comisiones", "Comisiones"], ["usuarios", "Usuarios"], ["alertas", "Alertas"], ["web", "Conexión web"]] as const;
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
        {tab === "alertas" && <Alertas data={data.alertas} run={run} pending={pending} />}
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
  const [f, setF] = useState({ ...data, cashDiscountPercent: String(cashDiscountFromSurcharge(data.listSurchargePercent)).replace(".", ","), lowMarginPercent: String(data.lowMarginPercent), sellerMaxDiscount: String(data.sellerMaxDiscount), defaultMinStock: String(data.defaultMinStock) });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const disc = parseNum(f.cashDiscountPercent);
  const sur = disc == null ? NaN : surchargeForCashDiscount(disc);
  return (
    <form className="ajx" onSubmit={(e) => { e.preventDefault(); run(() => A.saveGeneral({ ...f, listSurchargePercent: Number.isFinite(sur) ? sur : "" }), "Cambios guardados"); }}>
      <header className="ajx-head"><h2>General</h2><p>Marca, precios y permisos del sistema.</p></header>

      <Card title="Marca" desc="Cómo se ve el sistema.">
        <Row label="Nombre del negocio"><input value={f.brandName} onChange={set("brandName")} maxLength={60} /></Row>
        <Row label="Color principal" hint="Barra, botones y menú."><span className="ajx-color"><input type="color" value={f.primaryColor} onChange={set("primaryColor")} /><code>{f.primaryColor}</code></span></Row>
        <Row label="Color de acento" hint="Detalles y resaltados."><span className="ajx-color"><input type="color" value={f.accentColor} onChange={set("accentColor")} /><code>{f.accentColor}</code></span></Row>
      </Card>

      <Card title="Precios" desc="Cómo se calculan los precios de lista y cuándo avisar.">
        <Row label="Descuento en efectivo / transferencia" hint="Cargás el precio en efectivo; el de lista (crédito, cuotas y Mercado Pago) se calcula para que el efectivo tenga justo este descuento.">
          <Suffix unit="%"><input inputMode="decimal" value={f.cashDiscountPercent} onChange={set("cashDiscountPercent")} /></Suffix></Row>
        <p className="ajx-example">Un producto de <b>$ 20.000</b> en efectivo vale <b>{Number.isFinite(sur) ? ars(listPrice(20000, sur)) : "—"}</b> con tarjeta o Mercado Pago.</p>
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

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return <span className="ajx-switch"><input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} /><i aria-hidden="true" /></span>;
}

function Alertas({ data, run, pending }: { data: Data["alertas"]; run: RunFn; pending: boolean }) {
  const [f, setF] = useState({ pushStock: data.pushStock, pushWebSale: data.pushWebSale, pushWebIssue: data.pushWebIssue, emailDaily: data.emailDaily, emailDiffs: data.emailDiffs, dailySummaryHour: String(data.dailySummaryHour), dailySummaryEmail: data.dailySummaryEmail });
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, startTest] = useTransition();
  const sendMail = () => startTest(async () => { const r = await AV.sendTestEmail(); setTest(r.ok ? { ok: true, text: r.info ?? "Enviado" } : { ok: false, text: r.error }); });
  const hour = Math.min(23, Math.max(0, parseInt(f.dailySummaryHour, 10) || 0));
  return (
    <form className="ajx" onSubmit={(e) => { e.preventDefault(); run(() => AV.saveAlertSettings({ ...f, dailySummaryHour: hour }), "Alertas guardadas"); }}>
      <header className="ajx-head"><h2>Alertas</h2><p>Qué avisos llegan y por dónde. En el panel, la campanita siempre muestra todo lo pendiente.</p></header>

      <Card title="Avisos al celular (push)" desc="Aparecen en los dispositivos donde activaste los avisos. En iPhone: iOS 16.4 o superior y la app agregada a la pantalla de inicio.">
        {!data.pushReady && <p className="err small" style={{ margin: 0 }}>Faltan las claves de avisos en el servidor (VAPID). Hasta cargarlas no se puede activar ningún dispositivo.</p>}
        <Row label="Stock bajo o agotado" hint="Una vez por día y por prenda, después de una venta."><Switch checked={f.pushStock} onChange={(v) => setF({ ...f, pushStock: v })} /></Row>
        <Row label="Venta en la web" hint="Cuando entra una orden pagada. Solo la dueña."><Switch checked={f.pushWebSale} onChange={(v) => setF({ ...f, pushWebSale: v })} /></Row>
        <Row label="Algo de la web para revisar" hint="Sobreventa, pago sin stock, reintegro o diferencias del control diario. Solo la dueña."><Switch checked={f.pushWebIssue} onChange={(v) => setF({ ...f, pushWebIssue: v })} /></Row>
        <p className="muted small" style={{ margin: "4px 0" }}>Dispositivos activados: <b>{data.devices}</b>. Cada persona activa el suyo.</p>
        {data.pushReady && <PushToggle publicKey={data.publicKey} />}
      </Card>

      <Card title="Email" desc={data.emailReady ? "Se manda con Resend." : "Falta configurar Resend en el servidor (RESEND_API_KEY y EMAIL_FROM): hasta entonces no sale ningún email."}>
        <Row label="Resumen diario" hint="Ventas del día, stock bajo y pendientes."><Switch checked={f.emailDaily} onChange={(v) => setF({ ...f, emailDaily: v })} /></Row>
        <Row label="Hora del resumen" hint="Hora de Argentina (0 a 23). Sale una vez por día, desde esa hora."><Suffix unit="h"><input inputMode="numeric" value={f.dailySummaryHour} onChange={(e) => setF({ ...f, dailySummaryHour: e.target.value })} /></Suffix></Row>
        <Row label="Diferencias con la web" hint="Cuando el control diario encuentra algo distinto o falla."><Switch checked={f.emailDiffs} onChange={(v) => setF({ ...f, emailDiffs: v })} /></Row>
        <Row label="Enviar a" hint={`Vacío = a las dueñas (${data.ownerEmails.join(", ") || "ninguna"}).`}><input type="email" value={f.dailySummaryEmail} onChange={(e) => setF({ ...f, dailySummaryEmail: e.target.value })} placeholder="Una sola dirección" maxLength={120} /></Row>
        <div><button type="button" className="btn" disabled={testing || pending || !data.emailReady} onClick={sendMail}>{testing ? "Enviando…" : "Mandar un resumen de prueba"}</button></div>
        <p className={test?.ok ? "okmsg" : "err"} role="status" style={{ margin: 0, minHeight: 18 }}>{test?.text}</p>
        <p className="muted small" style={{ margin: 0 }}>Guardá antes de probar si cambiaste la dirección.</p>
      </Card>

      <div className="ajx-bar"><button className="btn primary" disabled={pending}>{pending ? "Guardando…" : "Guardar cambios"}</button></div>
    </form>
  );
}
