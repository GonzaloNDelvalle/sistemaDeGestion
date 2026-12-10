import { Suspense } from "react";
import { requireRole } from "@/lib/session";
import { getAjustesData } from "@/modules/ajustes/queries";
import { AjustesClient } from "@/modules/ajustes/ajustes-client";

export default function AjustesPage() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const me = await requireRole("OWNER");
  const data = await getAjustesData();
  return (
    <>
      <div className="top"><div><h1>Ajustes</h1><p className="muted">Lo que antes estaba fijo en la planilla, ahora lo cambiás acá.</p></div></div>
      <AjustesClient data={data} meId={me.id} />
    </>
  );
}
