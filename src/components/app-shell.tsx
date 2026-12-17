"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { NAV } from "@/lib/nav";
import { Logo } from "@/components/logo";
import { LogoutButton } from "@/components/logout-button";
import { Icon } from "@/modules/movil/ui";

type Props = {
  brand: { name: string; primary: string; accent: string; logoUrl: string | null };
  user: { name: string; role: "OWNER" | "SELLER" };
  alerts: { title: string; sub: string; href?: string; tone?: "bad" | "warn" }[];
  /** Panel de administración de la web conectada (solo la dueña). */
  webAdminUrl?: string | null;
  children: React.ReactNode;
};

const ICON = { "/": "home", "/venta": "bag", "/ventas": "list", "/stock": "box", "/productos": "tag", "/clientas": "users", "/cambios": "swap", "/calculadora": "calc", "/ganancias": "trend", "/compras": "cart", "/gastos": "wallet", "/importar": "upload", "/ajustes": "cog" } as const;

export function AppShell({ brand, user, alerts, webAdminUrl, children }: Props) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [bell, setBell] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const items = NAV.filter((n) => !n.owner || user.role === "OWNER");
  const current = items.find((n) => (n.href === "/" ? pathname === "/" : pathname === n.href || pathname.startsWith(n.href + "/")));

  // Cerrar el menú al navegar y con Escape
  useEffect(() => setMenu(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenu(false); setBell(false); } };
    const onClick = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest(".bellwrap")) setBell(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("click", onClick); };
  }, []);
  useEffect(() => { if (menu) drawerRef.current?.querySelector("a")?.focus(); }, [menu]);

  // Barra inferior del celular: lo que se usa con el pulgar. La vendedora solo ve lo suyo; el resto está en "Más".
  const TABS = ["/", "/venta", "/stock", "/calculadora"];
  const SHORT: Record<string, string> = { "/calculadora": "Calcular" };
  const MOBILE_HREF: Record<string, string> = { "/": "/m", "/venta": "/m/venta", "/stock": "/m/stock", "/calculadora": "/m/calcular" };
  const tabs = TABS.map((h) => items.find((n) => n.href === h)).filter((n): n is NonNullable<typeof n> => !!n && !n.soon);
  const initials = user.name.trim().split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?";
  const vars = { "--brand": brand.primary, "--brand-2": brand.accent } as CSSProperties;

  return (
    <div style={vars} className="flex-1">
      <div className="wrap">
        <header className="bar glass">
          <button className="burger" aria-label={menu ? "Cerrar menú" : "Abrir menú"} aria-expanded={menu} aria-controls="drawer" onClick={() => setMenu((m) => !m)}>
            <span />
          </button>
          <div className="ttl"><Logo src={brand.logoUrl ?? "/logo.png"} name={brand.name} height={24} className="brand-ink" /><span>{current?.label ?? ""}</span></div>
          <div className="sp" />
          <div className="bellwrap">
            <button className="bell" aria-label={`Alertas, ${alerts.length} sin leer`} aria-expanded={bell} aria-controls="alertPanel" onClick={(e) => { e.stopPropagation(); setBell((b) => !b); }}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>
              {alerts.length > 0 && <span className="badge">{alerts.length}</span>}
            </button>
            <div className="alertpanel glass strong" id="alertPanel" role="dialog" aria-label="Alertas" hidden={!bell}>
              <div className="eyebrow" style={{ marginBottom: 6 }}>Alertas</div>
              {alerts.length === 0 ? <p className="muted" style={{ margin: 0 }}>Sin alertas por ahora.</p> : (
                <ul className="rows">{alerts.map((a) => {
                  const body = <><i className={`dot ${a.tone ?? ""}`} aria-hidden="true" /><span>{a.title}<span className="sub">{a.sub}</span></span></>;
                  return <li key={a.title}>{a.href ? <Link href={a.href} className="alert-link" onClick={() => setBell(false)}>{body}</Link> : body}</li>;
                })}</ul>
              )}
            </div>
          </div>
          <span className="avatar" title={user.name} aria-hidden="true">{initials}</span>
        </header>
        <main>{children}</main>
      </div>

      <nav className="tabbar glass strong" aria-label="Atajos">
        {tabs.map((n) => (
          <Link key={n.href} href={MOBILE_HREF[n.href] ?? n.href}>
            <span className="ico" aria-hidden="true">{n.icon}</span><span>{SHORT[n.href] ?? n.label.split(" ")[0]}</span>
          </Link>
        ))}
        <button type="button" onClick={() => setMenu(true)} aria-label="Más opciones"><span className="ico" aria-hidden="true">☰</span><span>Más</span></button>
      </nav>

      <div className={`scrim${menu ? " on" : ""}`} onClick={() => setMenu(false)} />
      <aside id="drawer" ref={drawerRef} className={`glass strong${menu ? " on" : ""}`} aria-label="Menú principal">
        <div className="logo"><Logo src={brand.logoUrl ?? "/logo.png"} name={brand.name} height={34} className="brand-ink" /><span>Sistema de gestión</span></div>
        <nav id="nav">
          {items.filter((n) => !n.hidden).map((n) => (
            <div key={n.href}>
              {n.group && <div className="grp">{n.group}</div>}
              {n.soon ? (
                <span className="soon-item" aria-disabled="true"><span className="ico" aria-hidden="true"><Icon name={ICON[n.href as keyof typeof ICON] ?? "list"} size={20} /></span>{n.label}<span className="tag">Pronto</span></span>
              ) : (
                <Link href={n.href} className={current?.href === n.href ? "on" : ""} aria-current={current?.href === n.href ? "page" : undefined}>
                  <span className="ico" aria-hidden="true"><Icon name={ICON[n.href as keyof typeof ICON] ?? "list"} size={20} /></span>{n.label}
                </Link>
              )}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <div className="side-user"><span className="avatar" aria-hidden="true">{initials}</span><div><b>{user.name}</b><span>{user.role === "OWNER" ? "Dueña" : "Vendedora"}</span></div></div>
          {webAdminUrl && (
            <a href={webAdminUrl} className="btn sm primary web-link" style={{ textAlign: "center" }}>
              <Icon name="store" size={18} />Panel de la web<span aria-hidden="true">↗</span>
            </a>
          )}
          <Link href="/cuenta" className="btn sm" style={{ textAlign: "center" }}>Mi cuenta</Link>
          <Link href="/m" className="small only-m" style={{ display: "block", textAlign: "center" }}>Ir a la versión celular →</Link>
          <LogoutButton />
        </div>
      </aside>
    </div>
  );
}
