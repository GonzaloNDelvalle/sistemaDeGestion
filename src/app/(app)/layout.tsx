import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { getBrand } from "@/lib/settings";
import { AppShell } from "@/components/app-shell";
import { getAlerts } from "@/modules/inicio/queries";

// Leer la sesión necesita la cookie del pedido, así que va detrás de <Suspense> (Cache Components).
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<p className="p-8 muted">Cargando…</p>}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const [user, brand, alerts] = await Promise.all([requireUser(), getBrand(), getAlerts()]);
  // Hoy: stock agotado o bajo y devoluciones por recibir. Las de ventas web y margen llegan con sus etapas.
  return <AppShell brand={brand} user={user} alerts={alerts}>{children}</AppShell>;
}
