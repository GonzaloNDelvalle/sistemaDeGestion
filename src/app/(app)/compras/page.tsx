import { Suspense } from "react";
import { one } from "@/lib/paging";
import { requireRole } from "@/lib/session";
import { getCompras, getCosts } from "@/modules/compras/queries";
import { ComprasClient, CostosClient } from "@/modules/compras/compras-client";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function ComprasPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={null}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

async function Body({ searchParams }: { searchParams: SP }) {
  await requireRole("OWNER");
  const sp = await searchParams;
  const costos = one(sp.vista) === "costos";
  return (
    <>
      <div className="top"><div><h1>Compras y costos</h1><p className="muted">Cada compra suma stock y actualiza el costo promedio y el de reposición</p></div></div>
      {costos
        ? <CostosClient {...(await getCosts({ q: one(sp.q), sin: one(sp.sin) === "1", page: sp.page }))} />
        : <ComprasClient {...(await getCompras(sp.page))} />}
    </>
  );
}
