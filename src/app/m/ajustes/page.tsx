import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { pushConfigured, vapidPublicKey } from "@/modules/avisos/channels";
import { MobileAccount } from "@/modules/movil/account-mobile";
import { getWebAdminUrl } from "@/lib/web-link";

export default function MobileAjustes() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const user = await requireUser();
  const webAdminUrl = user.role === "OWNER" ? await getWebAdminUrl() : null;
  return <MobileAccount name={user.name} email={user.email} owner={user.role === "OWNER"} pushKey={pushConfigured() ? vapidPublicKey() : ""} webAdminUrl={webAdminUrl} />;
}
