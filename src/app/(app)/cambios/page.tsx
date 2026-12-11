import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { getSaleData } from "@/modules/ventas/queries";
import { getReturns } from "@/modules/devoluciones/queries";
import { DevolucionesClient } from "@/modules/devoluciones/devoluciones-client";

export default function CambiosPage() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const user = await requireUser();
  const [data, returns, cfg] = await Promise.all([getSaleData(user.role), getReturns(user.role), db.settings.findUniqueOrThrow({ where: { id: "main" }, select: { sellerCanRefund: true } })]);
  return (
    <>
      <div className="top"><div><h1>Cambios y devoluciones</h1></div></div>
      <DevolucionesClient returns={returns} variants={data.variants} methods={data.methods} customers={data.customers} surcharge={data.surcharge} canSeeMoney={user.role === "OWNER"} canRefund={user.role === "OWNER" || cfg.sellerCanRefund} />
    </>
  );
}
