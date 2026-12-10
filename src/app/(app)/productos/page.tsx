import { Suspense } from "react";
import { requireRole } from "@/lib/session";
import { getProductos } from "@/modules/productos/queries";
import { ProductosClient } from "@/modules/productos/productos-client";

export default function ProductosPage() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  await requireRole("OWNER");
  const data = await getProductos();
  return <ProductosClient {...data} />;
}
