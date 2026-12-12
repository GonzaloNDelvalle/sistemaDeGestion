import { ImageResponse } from "next/og";
import { getBrand } from "@/lib/settings";

/** Ícono de la app: iniciales del negocio en blanco sobre el color de marca (con margen para el recorte circular). */
export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const { size } = await ctx.params;
  const px = size === "192" ? 192 : size === "180" ? 180 : 512;
  const brand = await getBrand();
  const initials = brand.name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "•";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: brand.primary, color: "#faf7f2", fontSize: px * 0.42, fontWeight: 800, letterSpacing: -px * 0.02 }}>
        {initials}.
      </div>
    ),
    { width: px, height: px },
  );
}
