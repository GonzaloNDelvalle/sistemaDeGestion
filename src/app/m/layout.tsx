import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { getBrand } from "@/lib/settings";
import { getAlerts } from "@/modules/inicio/queries";
import { MobileShell } from "@/modules/movil/shell";
import "./mobile.css";

// App del celular: pantallas simples y táctiles (Inicio, Venta, Stock, Calcular, Ganancia, Cuenta). Lo demás está en la versión completa.
export default function MobileLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p style={{ padding: 32 }} className="muted">Cargando…</p>}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const [user, brand] = await Promise.all([requireUser(), getBrand()]);
  const alerts = await getAlerts(user.role);
  return <MobileShell brand={brand} user={user} alerts={alerts}>{children}</MobileShell>;
}
