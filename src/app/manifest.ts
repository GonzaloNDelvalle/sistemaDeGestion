import type { MetadataRoute } from "next";
import { getBrand } from "@/lib/settings";

/** Permite instalar el sistema como app desde el navegador del celular. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const brand = await getBrand();
  return {
    name: brand.name,
    short_name: brand.name.length > 12 ? brand.name.split(" ")[0] : brand.name,
    description: "Stock, ventas, costos y ganancias",
    start_url: "/m",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: brand.primary,
    theme_color: brand.primary,
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
