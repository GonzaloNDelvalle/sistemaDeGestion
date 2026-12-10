import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

export const SETTINGS_TAG = "settings";

/** Marca de la instalación. Se cachea y se invalida con revalidateTag(SETTINGS_TAG) al guardar Ajustes. */
export async function getBrand() {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");
  const s = await db.settings.findUnique({ where: { id: "main" } });
  return {
    name: s?.brandName ?? "Mi negocio",
    primary: s?.primaryColor ?? "#3d2105",
    accent: s?.accentColor ?? "#8e5a35",
    logoUrl: s?.logoUrl || "/logo.png",
  };
}
