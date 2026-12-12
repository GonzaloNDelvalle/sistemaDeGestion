import { Suspense } from "react";
import { one } from "@/lib/paging";
import { requireRole } from "@/lib/session";
import { getGastos } from "@/modules/gastos/queries";
import { GastosClient } from "@/modules/gastos/gastos-client";

export default function GastosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={null}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

async function Body({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("OWNER");
  const sp = await searchParams;
  const data = await getGastos(one(sp.mes));
  return (
    <>
      <div className="top"><div><h1>Gastos</h1><p className="muted">Alquiler, sueldos, envíos, publicidad… se restan de la ganancia del mes</p></div></div>
      <GastosClient {...data} />
    </>
  );
}
