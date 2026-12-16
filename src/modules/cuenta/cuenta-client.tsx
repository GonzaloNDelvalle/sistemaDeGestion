"use client";
import { useState, useTransition } from "react";
import { PushToggle } from "@/modules/avisos/push-toggle";
import { changeMyPassword } from "./actions";

export function CuentaClient({ name, email, role, pushKey }: { name: string; email: string; role: string; pushKey: string }) {
  const [f, setF] = useState({ current: "", next: "", again: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (f.next !== f.again) return setMsg({ ok: false, text: "Las dos claves nuevas no coinciden." });
    start(async () => {
      const r = await changeMyPassword({ current: f.current, next: f.next });
      setMsg(r.ok ? { ok: true, text: "Clave cambiada. Se cerraron tus otras sesiones abiertas." } : { ok: false, text: r.error });
      if (r.ok) setF({ current: "", next: "", again: "" });
    });
  };
  return (
    <section className="glass panel" style={{ maxWidth: 520 }}>
      <h2>{name}</h2>
      <p className="muted small" style={{ marginTop: -4 }}>{email} · {role === "OWNER" ? "Dueña" : "Vendedora"}</p>
      <h3>Avisos en este dispositivo</h3>
      {pushKey ? <PushToggle publicKey={pushKey} /> : <p className="muted small">Los avisos al celular todavía no están configurados en el servidor.</p>}
      <h3>Cambiar mi clave</h3>
      <form onSubmit={submit} style={{ display: "grid", gap: 12 }}>
        <label className="field">Clave actual<input type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></label>
        <label className="field">Clave nueva (mínimo 10 caracteres)<input type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></label>
        <label className="field">Repetí la clave nueva<input type="password" autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} /></label>
        <div><button className="btn primary" disabled={pending || !f.current || !f.next}>{pending ? "Guardando…" : "Cambiar clave"}</button></div>
        <p className={msg?.ok ? "okmsg" : "err"} role="status" style={{ minHeight: 20, margin: 0 }}>{msg?.text}</p>
      </form>
    </section>
  );
}
