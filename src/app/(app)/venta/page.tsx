import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { getSaleData } from "@/modules/ventas/queries";
import { VentaClient } from "@/modules/ventas/venta-client";

export default function VentaPage() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const user = await requireUser();
  const data = await getSaleData(user.role);
  return (
    <>
      <div className="top"><div><h1>Venta</h1></div></div>
      <VentaClient {...data} />
    </>
  );
}
