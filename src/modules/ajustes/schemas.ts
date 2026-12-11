import { z } from "zod";
import { parseNum } from "@/lib/number";

// Los números llegan escritos a mano: se acepta formato argentino (coma decimal, punto de miles).
const num = (min: number, max: number) =>
  z.preprocess((v) => (typeof v === "string" ? parseNum(v) ?? NaN : v), z.number({ error: "Poné un número" }).min(min, `Mínimo ${min}`).max(max, `Máximo ${max}`));
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido");
const name = (max: number) => z.string().trim().min(1, "Escribí un nombre").max(max, `Máximo ${max} caracteres`);

export const generalSchema = z.object({
  brandName: name(60),
  primaryColor: hex,
  accentColor: hex,
  listSurchargePercent: num(0, 100),
  lowMarginPercent: num(0, 100),
  sellerMaxDiscount: num(0, 100),
  sellerCanRefund: z.boolean(),
  defaultMinStock: num(0, 999).pipe(z.number().int("Tiene que ser un número entero")),
  skuPrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{0,4}$/, "Hasta 4 letras o números, sin espacios"),
});
export const nameSchema = name(40);
export const colorSchema = z.object({ name: name(40), hex });
export const userSchema = z.object({
  name: name(60),
  email: z.string().trim().toLowerCase().pipe(z.email("Email inválido")),
  role: z.enum(["OWNER", "SELLER"]),
  password: z.string().min(10, "La clave debe tener al menos 10 caracteres").max(128),
});
