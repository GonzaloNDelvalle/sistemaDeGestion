import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { CalculadoraClient } from "@/modules/calculadora/calculadora-client";

export default function CalculadoraPage() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  await requireRole("OWNER");
  const [s, methods] = await Promise.all([db.settings.findUniqueOrThrow({ where: { id: "main" } }), db.paymentMethod.findMany({ where: { isActive: true, isSystem: false, isStoreCredit: false }, orderBy: { sortOrder: "asc" } })]);
  return (
    <>
      <div className="top"><div><h1>Calculadora de precios</h1><p className="muted">Qué precio poner para ganar lo que querés, o qué ganancia deja un precio</p></div></div>
      <CalculadoraClient surcharge={Number(s.listSurchargePercent)} rounding={s.priceRounding} lowMargin={Number(s.lowMarginPercent)}
        methods={methods.map((m) => ({ id: m.id, name: m.name, list: m.priceType === "LIST", fee: Number(m.feePercent) }))} />
    </>
  );
}
