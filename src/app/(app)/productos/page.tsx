import { Suspense } from "react";
import { one } from "@/lib/paging";
import { requireRole } from "@/lib/session";
import { getProductos } from "@/modules/productos/queries";
import { ProductosClient } from "@/modules/productos/productos-client";

export default function ProductosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={null}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

async function Body({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("OWNER");
  const sp = await searchParams;
  const data = await getProductos({ q: one(sp.q), cat: one(sp.cat), noCost: one(sp.nocost) === "1", archived: one(sp.arch) === "1", page: sp.page });
  return <ProductosClient {...data} />;
}
