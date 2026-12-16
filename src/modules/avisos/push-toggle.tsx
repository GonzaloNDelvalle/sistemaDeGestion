"use client";
import { useEffect, useState, useTransition } from "react";
import { sendTestPush, subscribePush, unsubscribePush } from "./actions";

type State = "loading" | "unsupported" | "blocked" | "off" | "on";

const b64ToBytes = (b64: string) => {
  const s = (b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};

/** Activar o apagar los avisos en este dispositivo. En iPhone hace falta iOS 16.4+ y la app agregada a la pantalla de inicio. */
export function PushToggle({ publicKey, className = "btn" }: { publicKey: string; className?: string }) {
  const [state, setState] = useState<State>("loading");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      if (!publicKey || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      setState((await reg?.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, [publicKey]);

  const turnOn = () => start(async () => {
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "blocked" : "off"); return setMsg({ ok: false, text: "No diste permiso para los avisos." }); }
      const reg = (await navigator.serviceWorker.getRegistration("/sw.js")) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }));
      const r = await subscribePush(sub.toJSON(), navigator.userAgent);
      if (!r.ok) { await sub.unsubscribe(); return setMsg({ ok: false, text: r.error }); }
      setState("on"); setMsg({ ok: true, text: "Avisos activados en este dispositivo." });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "No se pudo activar" }); }
  });

  const turnOff = () => start(async () => {
    setMsg(null);
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await unsubscribePush(sub.endpoint); await sub.unsubscribe(); }
    setState("off"); setMsg({ ok: true, text: "Avisos apagados en este dispositivo." });
  });

  const test = () => start(async () => { const r = await sendTestPush(); setMsg(r.ok ? { ok: true, text: r.info ?? "Enviado" } : { ok: false, text: r.error }); });

  if (state === "loading") return null;
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {state === "unsupported" && <p className="muted small" style={{ margin: 0 }}>Este navegador no admite avisos. En iPhone: iOS 16.4 o superior y la app agregada a la pantalla de inicio.</p>}
      {state === "blocked" && <p className="muted small" style={{ margin: 0 }}>Los avisos están bloqueados en este navegador. Habilitalos desde la configuración del sitio.</p>}
      {state === "off" && <div><button type="button" className={`${className} primary`} disabled={pending} onClick={turnOn}>{pending ? "Activando…" : "Activar avisos en este dispositivo"}</button></div>}
      {state === "on" && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button type="button" className={className} disabled={pending} onClick={test}>Mandarme un aviso de prueba</button><button type="button" className={className} disabled={pending} onClick={turnOff}>Apagar en este dispositivo</button></div>}
      <p className={msg?.ok ? "okmsg" : "err"} role="status" style={{ margin: 0, minHeight: 18 }}>{msg?.text}</p>
    </div>
  );
}
