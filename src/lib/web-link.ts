import "server-only";
import { db } from "@/lib/db";

/**
 * Dirección del panel de administración de la web conectada, para el acceso directo de la dueña.
 * `WEB_ADMIN_URL` la fija a mano; si falta, se arma con la dirección de Ajustes > Conexión web + "/admin".
 * Sin web conectada devuelve null y no se muestra el acceso.
 */
export async function getWebAdminUrl(): Promise<string | null> {
  const override = safeUrl(process.env.WEB_ADMIN_URL);
  if (override) return override;
  const c = await db.connection.findUnique({ where: { id: "main" }, select: { type: true, baseUrl: true } });
  if (!c || c.type === "NONE" || !c.baseUrl) return null;
  const base = safeUrl(c.baseUrl);
  return base ? `${base}/admin` : null;
}

export function safeUrl(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.href.replace(/\/+$/, "");
  } catch {
    return null;
  }
}
