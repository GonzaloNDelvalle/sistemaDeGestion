import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { normalizeKey } from "@/lib/text";

/** Palabras de la búsqueda, sin acentos ni mayúsculas, con los comodines de LIKE escapados. */
export function searchWords(q: string): string[] {
  return normalizeKey(q).split(" ").filter(Boolean).slice(0, 8).map((w) => w.replace(/[\\%_]/g, "\\$&"));
}

/** Cada palabra tiene que aparecer (sin acentos) en alguna parte del texto; el orden no importa. */
const allWords = (hay: Prisma.Sql, words: string[]) =>
  Prisma.join(words.map((w) => Prisma.sql`unaccent(lower(${hay})) LIKE ${"%" + w + "%"}`), " AND ");

/** Ids de variantes que coinciden con la búsqueda (nombre, SKU, talle, color, categoría). `null` = sin búsqueda. */
export async function variantIdsMatching(q: string): Promise<string[] | null> {
  const words = searchWords(q);
  if (!words.length) return null;
  const hay = Prisma.sql`concat_ws(' ', p."name", v."sku", s."name", c."name", cat."name", par."name")`;
  const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT v."id" FROM "Variant" v
    JOIN "Product" p ON p."id" = v."productId"
    JOIN "Size" s ON s."id" = v."sizeId"
    LEFT JOIN "Color" c ON c."id" = v."colorId"
    JOIN "Category" cat ON cat."id" = p."categoryId"
    LEFT JOIN "Category" par ON par."id" = cat."parentId"
    WHERE ${allWords(hay, words)} LIMIT 2000`);
  return rows.map((r) => r.id);
}

/** Ids de productos que coinciden (nombre, categoría o SKU/color de alguna variante). */
export async function productIdsMatching(q: string): Promise<string[] | null> {
  const words = searchWords(q);
  if (!words.length) return null;
  const hay = Prisma.sql`concat_ws(' ', p."name", cat."name", par."name", (SELECT string_agg(concat_ws(' ', v."sku", c."name"), ' ') FROM "Variant" v LEFT JOIN "Color" c ON c."id" = v."colorId" WHERE v."productId" = p."id"))`;
  const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT p."id" FROM "Product" p
    JOIN "Category" cat ON cat."id" = p."categoryId"
    LEFT JOIN "Category" par ON par."id" = cat."parentId"
    WHERE ${allWords(hay, words)} LIMIT 2000`);
  return rows.map((r) => r.id);
}

/** Ids de clientas que coinciden (nombre, teléfono, email). */
export async function customerIdsMatching(q: string): Promise<string[] | null> {
  const words = searchWords(q);
  if (!words.length) return null;
  const hay = Prisma.sql`concat_ws(' ', cu."name", cu."phone", cu."email")`;
  const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT cu."id" FROM "Customer" cu WHERE ${allWords(hay, words)} LIMIT 2000`);
  return rows.map((r) => r.id);
}
