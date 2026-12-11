import { Suspense } from "react";
import { one } from "@/lib/paging";
import { requireUser } from "@/lib/session";
import { getCustomers } from "@/modules/clientas/queries";
import { ClientasClient } from "@/modules/clientas/clientas-client";

export default function ClientasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={null}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

async function Body({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const owner = user.role === "OWNER";
  const data = await getCustomers({ q: one(sp.q), onlyBalance: one(sp.saldo) === "1", inactive: owner && one(sp.inact) === "1", page: sp.page });
  return (
    <>
      <div className="top"><div><h1>Clientas</h1></div></div>
      <ClientasClient {...data} isOwner={owner} />
    </>
  );
}
