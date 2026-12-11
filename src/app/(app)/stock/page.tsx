import { Suspense } from "react";
import { one } from "@/lib/paging";
import { requireUser } from "@/lib/session";
import { getStock } from "@/modules/stock/queries";
import { StockClient } from "@/modules/stock/stock-client";

export default function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={null}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

async function Body({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const data = await getStock(user.role, { q: one(sp.q), cat: one(sp.cat), est: one(sp.est), page: sp.page });
  return (
    <>
      <div className="top"><div><h1>Stock</h1><p className="muted">{data.kpis.units} unidades · cada cambio queda en el historial</p></div></div>
      <StockClient {...data} canEdit={user.role === "OWNER"} />
    </>
  );
}
