import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { pushConfigured, vapidPublicKey } from "@/modules/avisos/channels";
import { CuentaClient } from "@/modules/cuenta/cuenta-client";

export default function CuentaPage() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const user = await requireUser();
  return (
    <>
      <div className="top"><div><h1>Mi cuenta</h1></div></div>
      <CuentaClient name={user.name} email={user.email} role={user.role} pushKey={pushConfigured() ? vapidPublicKey() : ""} />
    </>
  );
}
