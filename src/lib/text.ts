/** Minúsculas y sin acentos: "Negro" y "négro" son la misma clave. */
export const normalizeKey = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");

/** Código corto para el SKU a partir de un nombre: "Remeras" → "REM", "Único" → "UNI". */
export const skuCodeFrom = (name: string, length: number) =>
  normalizeKey(name).replace(/[^a-z0-9]/g, "").slice(0, length).toUpperCase() || "X";

const letters = (s: string) => normalizeKey(s).replace(/[^a-z0-9]/g, "").toUpperCase();

/** Código del modelo para el SKU: la prenda ("Vestido", "Musc") se omite y se toma la primera palabra del
 *  resto hasta 5 letras + iniciales de las demás. "Vestido Serena" → SEREN. Un nombre de una palabra se usa entero. */
export function modelCode(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const rest = words.length > 1 ? words.slice(1) : words;
  return (letters(rest[0] ?? "") .slice(0, 5) + rest.slice(1).map((w) => letters(w)[0] ?? "").join("")) || "X";
}
/** Color: 3 letras de la primera palabra + iniciales del resto. "Negro con arena" → NEGCA. */
export function colorCode(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (letters(words[0] ?? "").slice(0, 3) + words.slice(1).map((w) => letters(w)[0] ?? "").join("")) || "X";
}

/** Búsqueda por palabras sueltas, sin importar mayúsculas, acentos ni el orden: "remera negro" encuentra "Remera Lila · M · Negro". */
export function matchWords(haystack: string, query: string): boolean {
  const words = normalizeKey(query).split(" ").filter(Boolean);
  if (!words.length) return true;
  const h = normalizeKey(haystack);
  return words.every((w) => h.includes(w));
}
