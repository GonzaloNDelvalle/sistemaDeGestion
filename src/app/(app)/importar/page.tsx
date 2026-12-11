import { Suspense } from "react";
import { requireRole } from "@/lib/session";
import { ImportarClient } from "@/modules/importar/importar-client";

export const maxDuration = 60; // la importación escribe cientos de filas

export default function ImportarPage() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  await requireRole("OWNER");
  return (
    <>
      <div className="top"><div><h1>Importar y exportar</h1><p className="muted">Cargá el catálogo y el stock desde tu planilla de Excel.</p></div></div>
      <section className="glass panel" style={{ marginBottom: 16 }}>
        <h2>Exportar un respaldo</h2>
        <p className="muted small" style={{ marginTop: -4 }}>Un Excel con productos y stock, ventas con su detalle, devoluciones, clientas y todos los movimientos de stock. Guardalo en un lugar seguro (por ejemplo, una vez por semana): es tu copia propia de los datos.</p>
        <a className="btn primary" href="/api/export" download>Descargar respaldo (.xlsx)</a>
      </section>
      <ImportarClient />
    </>
  );
}
