"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { Logo } from "@/components/logo";
import { Icon, Sheet } from "./ui";

type Alert = { title: string; sub: string; href?: string; tone?: "bad" | "warn" };
type Props = { brand: { name: string; primary: string; accent: string; logoUrl: string | null }; user: { name: string; role: "OWNER" | "SELLER" }; alerts: Alert[]; children: React.ReactNode };

const CRUMB: Record<string, string> = { "/m": "Inicio", "/m/venta": "Venta", "/m/stock": "Stock", "/m/calcular": "Calcular", "/m/ganancia": "Ganancia", "/m/ajustes": "Cuenta" };

export function MobileShell({ brand, user, alerts, children }: Props) {
  const path = usePathname().replace(/\/$/, "") || "/m";
  const [bell, setBell] = useState(false);
  const owner = user.role === "OWNER";
  const initials = user.name.trim().split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?";
  const tabs: { href: string; label: string; icon: "home" | "box" | "bag" | "calc" | "trend"; fab?: boolean }[] = owner
    ? [{ href: "/m", label: "Inicio", icon: "home" }, { href: "/m/stock", label: "Stock", icon: "box" }, { href: "/m/venta", label: "Venta", icon: "bag", fab: true }, { href: "/m/calcular", label: "Calcular", icon: "calc" }, { href: "/m/ganancia", label: "Ganancia", icon: "trend" }]
    : [{ href: "/m", label: "Inicio", icon: "home" }, { href: "/m/venta", label: "Venta", icon: "bag", fab: true }, { href: "/m/stock", label: "Stock", icon: "box" }];
  const vars = { "--brand": brand.primary, "--brand-2": brand.accent } as CSSProperties;

  return (
    <div className="mx" style={vars}>
      <header className="mx-head">
        <div className="ttl"><Logo src={brand.logoUrl ?? "/logo.png"} name={brand.name} height={24} className="brand-ink" /><span className="crumb">{CRUMB[path] ?? ""}</span></div>
        <button className="mx-ib" aria-label={`Alertas, ${alerts.length}`} onClick={() => setBell(true)}>
          <Icon name="bell" />{alerts.length > 0 && <span className="n">{alerts.length}</span>}
        </button>
        <Link href="/m/ajustes" className="mx-ib mx-avatar" aria-label="Mi cuenta">{initials}</Link>
      </header>
      {children}
      <nav className="mx-tabs" aria-label="Secciones">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className={`${t.fab ? "fab " : ""}${path === t.href ? "on" : ""}`} aria-current={path === t.href ? "page" : undefined} aria-label={t.label}>
            <Icon name={t.icon} /><span style={t.fab ? { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" } : undefined}>{t.label}</span>
          </Link>
        ))}
      </nav>
      <Sheet open={bell} onClose={() => setBell(false)}>
        <h3>Alertas</h3>
        {alerts.length === 0 ? <p className="mx-empty">Sin alertas por ahora. Todo en orden.</p> : (
          <ul className="mx-list">
            {alerts.map((a) => (
              <li key={a.title}>
                <span style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                  <i className={`mx-sw`} style={{ background: a.tone === "bad" ? "var(--bad)" : a.tone === "warn" ? "var(--warn)" : "var(--brand-2)", marginTop: 5, width: 10, height: 10, border: 0 }} />
                  <span><strong>{a.title}</strong><span className="sub">{a.sub}</span></span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small" style={{ margin: 0 }}>Para resolver las alertas, abrí la versión completa desde Cuenta.</p>
      </Sheet>
    </div>
  );
}
