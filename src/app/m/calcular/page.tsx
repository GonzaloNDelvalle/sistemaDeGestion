import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { CalcularMobile } from "@/modules/movil/calcular-mobile";

export default function MobileCalcular() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  await requireRole("OWNER");
  const [s, methods] = await Promise.all([db.settings.findUniqueOrThrow({ where: { id: "main" } }), db.paymentMethod.findMany({ where: { isActive: true, isSystem: false, isStoreCredit: false } })]);
  const fee = (list: boolean) => Math.max(0, ...methods.filter((m) => (m.priceType === "LIST") === list).map((m) => Number(m.feePercent)));
  return <CalcularMobile surcharge={Number(s.listSurchargePercent)} rounding={s.priceRounding} lowMargin={Number(s.lowMarginPercent)} feeCash={fee(false)} feeList={fee(true)} />;
}
