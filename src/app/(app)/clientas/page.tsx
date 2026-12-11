import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { getCustomers } from "@/modules/clientas/queries";
import { ClientasClient } from "@/modules/clientas/clientas-client";

export default function ClientasPage() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const user = await requireUser();
  const rows = await getCustomers();
  return (
    <>
      <div className="top"><div><h1>Clientas</h1></div></div>
      <ClientasClient rows={rows} isOwner={user.role === "OWNER"} />
    </>
  );
}
