import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { getStock } from "@/modules/stock/queries";
import { StockClient } from "@/modules/stock/stock-client";

export default function StockPage() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  const user = await requireUser();
  const { rows, canSeeCosts } = await getStock(user.role);
  return (
    <>
      <div className="top"><div><h1>Stock</h1><p className="muted">{rows.length} variantes · cada cambio queda en el historial</p></div></div>
      <StockClient rows={rows} canEdit={user.role === "OWNER"} canSeeCosts={canSeeCosts} />
    </>
  );
}
