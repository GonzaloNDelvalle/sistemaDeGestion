import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { listPrice } from "@/lib/money";
import { effectiveCash } from "@/modules/ventas/pricing";
import { enqueue, type Tx } from "./outbox";
import { uuidFrom } from "./signing";
import { sendableToWeb } from "./web-rules";

const money = (n: number) => n.toFixed(2);

type SettingsRow = { listSurchargePercent: unknown; priceRounding: number };
type ProductFull = Prisma.ProductGetPayload<{ include: { category: { include: { parent: true } }; variants: { include: { size: true; color: true } } } }>;
const FULL = { category: { include: { parent: true } }, variants: { include: { size: true, color: true }, orderBy: { createdAt: "asc" as const } } };

/** Cuerpo de `PUT /products/{externalKey}` (contrato, sección 5). Los dos precios van calculados y redondeados, sin el descuento del producto (viaja aparte en `discountPercentage`). */
export function bodyFrom(p: ProductFull, s: SettingsRow) {
  const sur = Number(s.listSurchargePercent);
  return {
    name: p.name,
    category: { name: p.category.name, parent: p.category.parent?.name ?? null },
    discountPercentage: Number(p.discountPercentage),
    isActive: p.status === "ACTIVE" && p.syncToWeb,
    variants: p.variants.map((v) => {
      // Precios SIN el descuento del producto: la web lo aplica ella con `discountPercentage` (si fueran con descuento se descontaría dos veces)
      const cash = effectiveCash(Number(p.cashPrice), v.cashPriceOverride ? Number(v.cashPriceOverride) : null, 0);
      return {
        sku: v.sku,
        attribute1: v.size.name,
        attribute2: v.color ? { name: v.color.name, hex: v.color.hexCode } : null,
        listPrice: money(p.noSurcharge ? cash : listPrice(cash, sur, s.priceRounding)),
        cashPrice: money(cash),
        isActive: v.isActive && p.status === "ACTIVE" && p.syncToWeb,
      };
    }),
  };
}

/**
 * Anota el alta o la edición de un producto en la web. Productos que no se sincronizan y nunca se subieron no se envían;
 * si ya estaban en la web y se les apaga la opción, se envían como inactivos.
 */
export async function queueProductUpsert(tx: Tx, productId: string): Promise<boolean> {
  return (await queueProductsUpsert(tx, [productId])).queued > 0;
}

const BATCH = 50;

/**
 * Lo mismo para varios productos, con pocas consultas (cargados de una vez): se usa al renombrar o mover una categoría,
 * que puede tocar decenas de productos dentro de una transacción. Los productos con alguna variante sin color no se
 * envían (la web los rechazaría) y se cuentan en `skipped`.
 */
export async function queueProductsUpsert(tx: Tx, productIds: readonly string[]): Promise<{ queued: number; skipped: number }> {
  if (!productIds.length) return { queued: 0, skipped: 0 };
  const c = await tx.connection.findUnique({ where: { id: "main" } });
  if (!c || !c.isEnabled || c.type !== "OL") return { queued: 0, skipped: 0 };
  const ids = [...productIds];
  const [settings, products, links] = await Promise.all([
    tx.settings.findUniqueOrThrow({ where: { id: "main" } }),
    tx.product.findMany({ where: { id: { in: ids } }, include: FULL }),
    tx.externalLink.findMany({ where: { entityType: "PRODUCT", localId: { in: ids } }, select: { localId: true } }),
  ]);
  const linked = new Set(links.map((l) => l.localId));
  const wanted = products.filter((p) => p.syncToWeb || linked.has(p.id));
  const ready = wanted.filter(sendableToWeb);
  if (ready.length === 1) {
    await enqueue(tx, "product.upsert", { externalKey: ready[0].id, body: bodyFrom(ready[0], settings) } as unknown as Prisma.InputJsonValue);
  } else if (ready.length > 1) {
    // createdAt creciente: el outbox despacha en orden estricto
    const now = Date.now();
    const rows = ready.map((p, i) => ({
      direction: "OUT" as const, type: "product.upsert", eventId: randomUUID(), createdAt: new Date(now + i),
      payload: { externalKey: p.id, body: bodyFrom(p, settings) } as unknown as Prisma.InputJsonValue,
    }));
    for (let i = 0; i < rows.length; i += BATCH) await tx.integrationEvent.createMany({ data: rows.slice(i, i + BATCH) });
  }
  return { queued: ready.length, skipped: wanted.length - ready.length };
}

/** Guarda los vínculos que devuelve la web y manda el stock inicial de las variantes que recién aparecen. */
export async function applyUpsertResponse(payload: { externalKey: string }, body: unknown) {
  const r = body as { productId?: string; variants?: { sku: string; variantId: string }[] } | null;
  if (!r?.productId || !Array.isArray(r.variants)) return;
  await db.$transaction(async (tx) => {
    await tx.externalLink.upsert({
      where: { entityType_localId: { entityType: "PRODUCT", localId: payload.externalKey } },
      create: { entityType: "PRODUCT", localId: payload.externalKey, externalId: r.productId! },
      update: { externalId: r.productId! },
    });
    const vs = await tx.variant.findMany({ where: { sku: { in: r.variants!.map((v) => v.sku) } }, select: { id: true, sku: true, stock: true } });
    const have = new Map((await tx.externalLink.findMany({ where: { entityType: "VARIANT", localId: { in: vs.map((v) => v.id) } } })).map((l) => [l.localId, l]));
    const extOf = new Map(r.variants!.map((x) => [x.sku, x.variantId]));
    const create = vs.filter((v) => !have.has(v.id));
    if (create.length) await tx.externalLink.createMany({ data: create.map((v) => ({ entityType: "VARIANT" as const, localId: v.id, externalId: extOf.get(v.sku)! })), skipDuplicates: true });
    for (const v of vs) { const h = have.get(v.id); if (h && h.externalId !== extOf.get(v.sku)) await tx.externalLink.update({ where: { id: h.id }, data: { externalId: extOf.get(v.sku)! } }); }
    // Una variante nueva en la web arranca en 0: se le manda el stock actual como diferencia
    const init = create.filter((v) => v.stock > 0);
    if (init.length) {
      await tx.integrationEvent.createMany({
        data: init.map((v) => ({ direction: "OUT" as const, type: "stock.adjust", eventId: uuidFrom(`init:${v.id}`), payload: { reference: { type: "ADJUSTMENT", id: `init-${v.id}` }, lines: [{ sku: v.sku, delta: v.stock }] } as Prisma.InputJsonValue })),
        skipDuplicates: true,
      });
    }
  });
}

/** Sube a la web todos los productos que se sincronizan (y baja los que ya estaban y dejaron de sincronizarse). Se usa una vez al conectar y cuando cambia el recargo. */
export async function publishCatalog(): Promise<{ queued: number }> {
  const c = await db.connection.findUnique({ where: { id: "main" } });
  if (!c || !c.isEnabled || c.type !== "OL") return { queued: 0 };
  const [settings, products, links] = await Promise.all([
    db.settings.findUniqueOrThrow({ where: { id: "main" } }),
    db.product.findMany({ include: FULL, orderBy: { name: "asc" } }),
    db.externalLink.findMany({ where: { entityType: "PRODUCT" }, select: { localId: true } }),
  ]);
  const linked = new Set(links.map((l) => l.localId));
  const rows = products.filter((p) => (p.syncToWeb || linked.has(p.id)) && sendableToWeb(p)).map((p, i) => ({
    direction: "OUT" as const, type: "product.upsert", eventId: randomUUID(), createdAt: new Date(Date.now() + i),
    payload: { externalKey: p.id, body: bodyFrom(p, settings) } as unknown as Prisma.InputJsonValue,
  }));
  for (let i = 0; i < rows.length; i += 50) await db.integrationEvent.createMany({ data: rows.slice(i, i + 50) });
  return { queued: rows.length };
}
