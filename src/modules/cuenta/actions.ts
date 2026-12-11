"use server";
import { headers } from "next/headers";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

const schema = z.object({
  current: z.string().min(1, "Escribí tu clave actual").max(128),
  next: z.string().min(10, "La clave nueva debe tener al menos 10 caracteres").max(128),
});

/** Cambia la clave de quien está usando el sistema. Cierra sus demás sesiones abiertas. */
export async function changeMyPassword(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireUser();
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  if (p.data.current === p.data.next) return { ok: false, error: "La clave nueva tiene que ser distinta de la actual." };

  const account = await db.account.findFirst({ where: { userId: me.id, providerId: "credential" }, select: { id: true, password: true } });
  if (!account?.password) return { ok: false, error: "Esta cuenta no tiene clave." };
  if (!(await verifyPassword({ hash: account.password, password: p.data.current }))) return { ok: false, error: "La clave actual no es correcta." };

  await db.account.update({ where: { id: account.id }, data: { password: await hashPassword(p.data.next) } });
  const current = await auth.api.getSession({ headers: await headers() });
  await db.session.deleteMany({ where: { userId: me.id, ...(current?.session.id ? { id: { not: current.session.id } } : {}) } });
  return { ok: true };
}
