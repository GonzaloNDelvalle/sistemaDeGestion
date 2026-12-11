import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { listSales } from "@/modules/ventas/historial-actions";
import { HistorialClient } from "@/modules/ventas/historial-client";

export default function VentasPage() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const user = await requireUser();
  const [initial, channels] = await Promise.all([
    listSales({ days: 1, channelId: null, q: "", includeVoided: false }),
    db.salesChannel.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <>
      <div className="top"><div><h1>Ventas realizadas</h1><p className="muted">Todo lo vendido: buscá una venta, mirá su detalle{user.role === "OWNER" ? " o anulala si hubo un error" : ""}.</p></div></div>
      <HistorialClient initial={initial} channels={channels} isOwner={user.role === "OWNER"} />
    </>
  );
}
