import "server-only";
import { db } from "@/lib/db";
import { connectorSecret } from "./client";
import type { ReconDetail } from "./reconcile";

export const KNOWN_WEB_METHODS = [
  { key: "MERCADOPAGO:credit_card", label: "Mercado Pago · tarjeta de crédito" },
  { key: "MERCADOPAGO:debit_card", label: "Mercado Pago · tarjeta de débito" },
  { key: "MERCADOPAGO:account_money", label: "Mercado Pago · dinero en cuenta" },
  { key: "MERCADOPAGO:", label: "Mercado Pago · otro medio" },
  { key: "BANK_TRANSFER:", label: "Transferencia bancaria" },
  { key: "CASH:", label: "Efectivo al retirar" },
];

export async function getConexionData() {
  const [conn, maps, methods, events, reviewSales, run, linked, toSync, pendingCount] = await Promise.all([
    db.connection.findUnique({ where: { id: "main" } }),
    db.webPaymentMap.findMany(),
    db.paymentMethod.findMany({ where: { isActive: true, isSystem: false, isStoreCredit: false }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.integrationEvent.findMany({ where: { status: { in: ["NEEDS_REVIEW", "FAILED"] } }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.sale.findMany({ where: { needsReview: true }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, number: true, reviewNote: true, syncStatus: true } }),
    db.reconciliationRun.findFirst({ orderBy: { createdAt: "desc" } }),
    db.externalLink.count({ where: { entityType: "VARIANT" } }),
    db.product.count({ where: { syncToWeb: true } }),
    db.integrationEvent.count({ where: { direction: "OUT", status: "PENDING" } }),
  ]);
  const mapBy = new Map(maps.map((m) => [m.externalKey, m.methodId]));
  // Formas de pago que la web ya mandó y todavía no tienen equivalencia
  const seen = new Set<string>();
  for (const k of KNOWN_WEB_METHODS) seen.add(k.key);
  for (const m of maps) seen.add(m.externalKey);
  return {
    type: conn?.type ?? "NONE", baseUrl: conn?.baseUrl ?? "", isEnabled: conn?.isEnabled ?? false,
    status: conn?.status ?? "UNKNOWN", lastCheckAt: conn?.lastCheckAt?.toISOString() ?? null, lastError: conn?.lastError ?? null,
    secretSet: !!connectorSecret(),
    payments: [...seen].map((key) => ({ key, label: KNOWN_WEB_METHODS.find((k) => k.key === key)?.label ?? key, methodId: mapBy.get(key) ?? "" })),
    methods,
    events: events.map((e) => ({ id: e.id, dir: e.direction, type: e.type, status: e.status, at: e.createdAt.toISOString(), error: e.lastError, attempts: e.attempts })),
    reviewSales: reviewSales.map((s) => ({ id: s.id, number: s.number, note: s.reviewNote, sync: s.syncStatus })),
    pendingCount, linked, toSync,
    run: run ? { at: run.createdAt.toISOString(), status: run.status, diffCount: run.diffCount, detail: run.detail as unknown as ReconDetail } : null,
  };
}
export type ConexionData = Awaited<ReturnType<typeof getConexionData>>;
