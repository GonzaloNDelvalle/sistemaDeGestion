"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PushToggle } from "@/modules/avisos/push-toggle";
import { authClient } from "@/lib/auth-client";
import { Icon } from "./ui";

export function MobileAccount({ name, email, owner, pushKey, webAdminUrl }: { name: string; email: string; owner: boolean; pushKey: string; webAdminUrl?: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const initials = name.trim().split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?";
  return (
    <main className="mx-main">
      <section className="mx-hero" style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ width: 62, height: 62, borderRadius: "50%", background: "rgba(255,255,255,.18)", display: "grid", placeItems: "center", fontSize: 22, fontWeight: 700, flex: "none", position: "relative", zIndex: 1 }}>{initials}</span>
        <div style={{ position: "relative", zIndex: 1, minWidth: 0 }}><div style={{ fontSize: 20, fontWeight: 700 }}>{name}</div><div className="sub" style={{ wordBreak: "break-all" }}>{email}</div><span className="pill-d" style={{ marginTop: 6 }}>{owner ? "Dueña" : "Vendedora"}</span></div>
      </section>

      <section className="mx-card" style={{ padding: "6px 16px" }}>
        <Link href="/cuenta" className="mx-setrow"><Icon name="key" /><span className="t">Mi cuenta<span>Cambiar la clave y cerrar otras sesiones</span></span></Link>
        <Link href="/?full=1" className="mx-setrow"><Icon name="monitor" /><span className="t">Versión completa<span>Productos, compras, gastos, cambios, importar y más</span></span></Link>
        {webAdminUrl && <a href={webAdminUrl} className="mx-setrow"><Icon name="store" /><span className="t">Panel de la web<span>Órdenes, productos y contenido de la tienda</span></span></a>}
      </section>

      <section className="mx-card">
        <h2>Avisos</h2>
        {pushKey ? <PushToggle publicKey={pushKey} className="mx-btn" /> : <p className="muted small" style={{ margin: 0 }}>Todavía no están configurados en el servidor.</p>}
      </section>

      <section className="mx-card">
        <h2>Instalar la app</h2>
        <p className="muted small" style={{ margin: 0 }}><b>Android (Chrome):</b> menú ⋮ → “Instalar app”.<br /><b>iPhone (Safari):</b> botón Compartir → “Agregar a pantalla de inicio”.</p>
      </section>

      <button className="mx-btn" disabled={busy} onClick={async () => { setBusy(true); await authClient.signOut(); router.replace("/login"); router.refresh(); }}><Icon name="logout" /> {busy ? "Saliendo…" : "Cerrar sesión"}</button>
    </main>
  );
}
