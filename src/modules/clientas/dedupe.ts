import "server-only";
import { db } from "@/lib/db";
import { normalizeKey } from "@/lib/text";

const digits = (s: string) => s.replace(/\D/g, "");

/** Devuelve el nombre de una clienta que ya existe con el mismo nombre o el mismo teléfono (ignora a `exceptId`). */
export async function findDuplicate(name: string, phone: string | null | undefined, exceptId?: string): Promise<string | null> {
  const all = await db.customer.findMany({ where: exceptId ? { id: { not: exceptId } } : {}, select: { name: true, phone: true } });
  const key = normalizeKey(name), ph = phone ? digits(phone) : "";
  const hit = all.find((c) => normalizeKey(c.name) === key || (ph.length >= 6 && c.phone && digits(c.phone) === ph));
  return hit?.name ?? null;
}
