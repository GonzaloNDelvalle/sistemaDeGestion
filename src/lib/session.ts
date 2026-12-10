import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export type Role = "OWNER" | "SELLER";
export type CurrentUser = { id: string; name: string; email: string; role: Role };

/** Usuario de la sesión actual, o null. Lee cookies: usar siempre dentro de <Suspense>. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  await connection(); // la sesión depende del pedido y de la hora: nunca se prerenderiza
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;
  const u = session.user as typeof session.user & { role?: string; isActive?: boolean };
  if (u.isActive === false) return null;
  return { id: u.id, name: u.name, email: u.email, role: u.role === "OWNER" ? "OWNER" : "SELLER" };
}

/** Pide sesión; si no hay, manda al login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Pide un rol. La vendedora que entra a algo de la dueña vuelve al inicio. Usar también en cada server action. */
export async function requireRole(role: Role): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== role && user.role !== "OWNER") redirect("/");
  return user;
}
