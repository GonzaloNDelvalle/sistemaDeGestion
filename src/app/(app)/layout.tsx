import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { getBrand } from "@/lib/settings";
import { AppShell } from "@/components/app-shell";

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
  // Las alertas reales (stock bajo, ventas web, margen) llegan en etapas siguientes.
  return <AppShell brand={brand} user={user} alerts={[]}>{children}</AppShell>;
}
