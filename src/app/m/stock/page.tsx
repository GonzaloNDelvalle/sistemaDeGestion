import { Suspense } from "react";
import { one } from "@/lib/paging";
import { requireUser } from "@/lib/session";
import { getStock } from "@/modules/stock/queries";
import { StockMobile } from "@/modules/movil/stock-mobile";

export default function MobileStock({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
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
  return <StockMobile rows={data.rows} total={data.total} page={data.page} pages={data.pages} kpis={data.kpis} categories={data.categories} />;
}
