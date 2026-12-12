import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { getSaleData } from "@/modules/ventas/queries";
import { VentaMobile } from "@/modules/movil/venta-mobile";

export default function MobileVenta() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const user = await requireUser();
  const d = await getSaleData(user.role);
  return <VentaMobile variants={d.variants} categories={d.categories} methods={d.methods} channels={d.channels} surcharge={d.surcharge} />;
}
