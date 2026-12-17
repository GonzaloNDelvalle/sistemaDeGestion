import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { getBrand } from "@/lib/settings";
import { AppShell } from "@/components/app-shell";
import { getAlerts } from "@/modules/inicio/queries";
import { getWebAdminUrl } from "@/lib/web-link";

// Leer la sesión necesita la cookie del pedido, así que va detrás de <Suspense> (Cache Components).
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<p className="p-8 muted">Cargando…</p>}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const [user, brand] = await Promise.all([requireUser(), getBrand()]);
  // El panel de la web es solo para la dueña (la vendedora no administra la tienda)
  const [alerts, webAdminUrl] = await Promise.all([getAlerts(user.role), user.role === "OWNER" ? getWebAdminUrl() : null]);
  return <AppShell brand={brand} user={user} alerts={alerts} webAdminUrl={webAdminUrl}>{children}</AppShell>;
}
