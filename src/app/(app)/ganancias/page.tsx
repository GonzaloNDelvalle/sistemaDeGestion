import { Suspense } from "react";
import { one } from "@/lib/paging";
import { requireRole } from "@/lib/session";
import { getGanancias } from "@/modules/ganancias/queries";
import { GananciasClient } from "@/modules/ganancias/ganancias-client";

export default function GananciasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={null}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

async function Body({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("OWNER");
  const sp = await searchParams;
  const data = await getGanancias(one(sp.desde), one(sp.hasta));
  return (
    <>
      <div className="top"><div><h1>Ganancias</h1><p className="muted">Lo vendido siempre se muestra completo; la ganancia solo cuenta lo que tiene costo cargado</p></div></div>
      <GananciasClient {...data} />
    </>
  );
}
