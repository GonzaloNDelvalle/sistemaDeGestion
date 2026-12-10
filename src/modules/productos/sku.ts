import { colorCode, modelCode } from "@/lib/text";

/** SKU = [prefijo-]CATEGORÍA-MODELO-TALLE-COLOR. Se arma una vez al crear la variante y después no cambia. */
export function buildSku(o: { prefix: string | null; categoryCode: string; productName: string; sizeCode: string; colorName: string | null }) {
  return [o.prefix || null, o.categoryCode, modelCode(o.productName), o.sizeCode, o.colorName ? colorCode(o.colorName) : "X"].filter(Boolean).join("-");
}
