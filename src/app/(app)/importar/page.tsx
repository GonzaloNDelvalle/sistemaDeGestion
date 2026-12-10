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
      <ImportarClient />
    </>
  );
}
