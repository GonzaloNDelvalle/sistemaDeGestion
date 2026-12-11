// Números escritos a mano en formato argentino. Puro: lo usan el navegador y el servidor.
// "15.000" = 15000 (punto de miles), "15.000,50" = 15000,5, "19,5" = 19,5, "19.5" = 19,5 (punto decimal).
// Con un solo punto y tres dígitos después ("1.500", "15.000") se entiende como miles: así se escribe un precio.

/** Devuelve el número o null si el texto no es un número válido (vacío, letras, negativo...). */
export function parseNum(input: string | number | null | undefined): number | null {
  if (typeof input === "number") return Number.isFinite(input) && input >= 0 ? input : null;
  if (input == null) return null;
  let s = String(input).trim().replace(/^\$\s*/, "").replace(/\s+/g, "");
  if (s === "") return null;
  if (!/^[\d.,]+$/.test(s)) return null;

  const lastComma = s.lastIndexOf(","), lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    // Tiene los dos: el último que aparece es el decimal y el otro es de miles
    const dec = lastComma > lastDot ? "," : ".", thou = dec === "," ? "." : ",";
    if (s.split(dec).length > 2) return null;
    s = s.split(thou).join("").replace(dec, ".");
  } else if (lastComma >= 0) {
    if (s.split(",").length > 2) return null; // "1,500,000" no es argentino
    s = s.replace(",", ".");
  } else if (lastDot >= 0) {
    const parts = s.split(".");
    const thousands = parts.length > 2 || (parts[1].length === 3 && parts[0] !== "0" && parts[0].length >= 1 && parts[0].length <= 3);
    if (thousands) {
      if (!parts.slice(1).every((p) => p.length === 3)) return null; // "1.50.000" no se entiende
      s = parts.join("");
    }
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
