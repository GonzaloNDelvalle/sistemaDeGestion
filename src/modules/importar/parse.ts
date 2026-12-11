import type ExcelJS from "exceljs";
import { normalizeKey, skuCodeFrom } from "@/lib/text";

/** Resultado de leer la planilla de OL. Es puro: no toca la base, así se puede mostrar antes de guardar. */
export type ImportVariant = { sku: string; size: string; color: string | null; price: number; stock: number; details: string | null };
export type ImportProduct = { name: string; category: string; parent: string | null; noSurcharge: boolean; syncToWeb: boolean; notes: string | null; cashPrice: number; variants: (ImportVariant & { priceOverride: number | null })[] };
export type ImportPlan = {
  categories: { name: string; code: string; parent: string | null }[];
  sizes: string[];
  colors: { name: string; key: string }[];
  products: ImportProduct[];
  errors: string[];
  warnings: string[];
  counts: { products: number; variants: number; units: number; sale: number };
};

const CATEGORIES_PARENT = { name: "Accesorios", code: "ACC" };
const SALE = { name: "Sale", code: "SAL" };

function val(c: ExcelJS.CellValue | undefined): string | number | null {
  if (c == null) return null;
  if (typeof c === "object") {
    if ("result" in c) return val(c.result as ExcelJS.CellValue);
    if ("richText" in c) return c.richText.map((t) => t.text).join("");
    if ("text" in c) return String(c.text);
    if (c instanceof Date) return c.toISOString();
    return null;
  }
  return c as string | number;
}
const str = (c: ExcelJS.CellValue | undefined) => { const v = val(c); return v == null ? "" : String(v).replace(/\s+/g, " ").trim(); };
const numOf = (c: ExcelJS.CellValue | undefined) => { const v = val(c); if (v == null || v === "") return null; const n = typeof v === "number" ? v : Number(String(v).replace(/[$\s.]/g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };

/** El SKU viaja a la web y en direcciones: solo letras, números y guiones ("B&W" → "BW"). */
export const cleanSku = (v: string) => v.toUpperCase().replace(/\s+/g, "").replace(/[^A-Z0-9._-]/g, "");

export function parseWorkbook(wb: ExcelJS.Workbook, skuPrefix: string): ImportPlan {
  const errors: string[] = [], warnings: string[] = [];
  const get = (n: string) => wb.worksheets.find((w) => normalizeKey(w.name) === normalizeKey(n));

  // Config: categorías con su código y talles en orden
  const categories = new Map<string, { name: string; code: string; parent: string | null }>();
  const sizes: string[] = [];
  const cfg = get("Config");
  if (cfg) for (let r = 13; r <= 80; r++) {
    const row = cfg.getRow(r), cat = str(row.getCell(1).value), code = str(row.getCell(2).value).toUpperCase(), size = str(row.getCell(3).value);
    if (cat && code) categories.set(normalizeKey(cat), { name: cat, code, parent: null });
    if (size) sizes.push(size);
  } else warnings.push("No se encontró la pestaña Config: los códigos de categoría se generan solos.");
  if (!categories.has(normalizeKey(CATEGORIES_PARENT.name))) categories.set(normalizeKey(CATEGORIES_PARENT.name), { ...CATEGORIES_PARENT, parent: null });
  if (!categories.has(normalizeKey(SALE.name))) categories.set(normalizeKey(SALE.name), { ...SALE, parent: null });
  const registerSize = (s: string) => { if (!sizes.some((x) => normalizeKey(x) === normalizeKey(s))) sizes.push(s); return sizes.find((x) => normalizeKey(x) === normalizeKey(s))!; };

  const colorSpellings = new Map<string, Map<string, number>>();
  const noteColor = (c: string | null) => { if (!c) return; const k = normalizeKey(c); const m = colorSpellings.get(k) ?? new Map(); m.set(c, (m.get(c) ?? 0) + 1); colorSpellings.set(k, m); };

  type Row = { sku: string; name: string; category: string; parent: string | null; size: string; color: string | null; price: number; stock: number; details: string | null; src: string; line: number };
  const rows: Row[] = [];
  const skus = new Set<string>();

  for (const [sheet, accessories] of [["Productos", false], ["Accesorios", true]] as const) {
    const ws = get(sheet);
    if (!ws) { (accessories ? warnings : errors).push(`Falta la pestaña ${sheet}.`); continue; }
    for (let r = 2; r <= ws.rowCount; r++) {
      const row = ws.getRow(r), name = str(row.getCell(2).value), sku = cleanSku(str(row.getCell(1).value));
      if (!name && !sku) continue;
      const at = `${sheet}, fila ${r}`;
      const catRaw = str(row.getCell(3).value);
      const price = numOf(row.getCell(8).value);
      const actual = numOf(row.getCell(11).value);
      const stock = actual ?? Math.max(0, (numOf(row.getCell(9).value) ?? 0) - (numOf(row.getCell(10).value) ?? 0));
      if (!name) { errors.push(`${at}: falta el nombre.`); continue; }
      if (!sku) { errors.push(`${at} (${name}): falta el SKU.`); continue; }
      if (!catRaw) { errors.push(`${at} (${name}): falta la categoría.`); continue; }
      if (price == null || price <= 0) { errors.push(`${at} (${name}): falta el precio efectivo/transferencia.`); continue; }
      if (skus.has(sku)) { errors.push(`${at}: el SKU ${sku} está repetido.`); continue; }
      skus.add(sku);
      if (!Number.isInteger(stock) || stock < 0) { errors.push(`${at} (${name}): el stock debe ser un número entero, no negativo.`); continue; }
      const size = registerSize(str(row.getCell(4).value) || "Único");
      const color = str(row.getCell(5).value) || null;
      noteColor(color);
      const category = catRaw; let parent: string | null = null;
      if (accessories) { parent = CATEGORIES_PARENT.name; }
      else if (!categories.has(normalizeKey(catRaw))) { warnings.push(`${at}: la categoría "${catRaw}" no está en Config; se crea con código automático.`); }
      rows.push({ sku, name, category, parent, size, color, price, stock, details: str(row.getCell(14).value) || null, src: sheet, line: r });
    }
  }

  // Sale: cada fila es una pieza única, sin recargo y sin web
  const sale = get("Sale");
  let saleCount = 0;
  if (sale) for (let r = 2; r <= sale.rowCount; r++) {
    const row = sale.getRow(r), n = numOf(row.getCell(1).value), name = str(row.getCell(2).value);
    if (n == null && !name) continue;
    const at = `Sale, fila ${r}`;
    if (n == null || !name) { errors.push(`${at}: falta el número o la prenda.`); continue; }
    const price = numOf(row.getCell(6).value);
    if (price == null || price <= 0) { errors.push(`${at} (${name}): falta el precio.`); continue; }
    const sku = `${skuPrefix ? skuPrefix + "-" : ""}SAL-${n}`;
    if (skus.has(sku)) { errors.push(`${at}: el SKU ${sku} está repetido.`); continue; }
    skus.add(sku);
    const color = str(row.getCell(4).value) || null; noteColor(color);
    rows.push({ sku, name, category: SALE.name, parent: null, size: registerSize(str(row.getCell(3).value) || "Único"), color, price, stock: normalizeKey(str(row.getCell(7).value)) === "disponible" ? 1 : 0, details: str(row.getCell(5).value) || null, src: "Sale", line: r });
    saleCount++;
  }

  // Colores: mayúsculas y minúsculas se unifican; otra palabra es otro color
  const colors = [...colorSpellings.entries()].map(([key, m]) => {
    const best = [...m.entries()].sort((a, b) => (/^[A-ZÁÉÍÓÚÑ]/.test(b[0]) ? 1 : 0) - (/^[A-ZÁÉÍÓÚÑ]/.test(a[0]) ? 1 : 0) || b[1] - a[1])[0][0];
    return { key, name: best.charAt(0).toUpperCase() + best.slice(1) };
  }).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const colorName = new Map(colors.map((c) => [c.key, c.name]));

  // Agrupar variantes en productos por nombre exacto (sin espacios sobrantes) dentro de su categoría
  const groups = new Map<string, Row[]>();
  for (const r of rows) { const k = `${normalizeKey(r.parent ?? r.category)}|${r.parent ? "cintos" : ""}|${r.name}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(r); }
  const products: ImportProduct[] = [];
  for (const list of groups.values()) {
    const first = list[0], isSale = first.src === "Sale";
    const freq = new Map<number, number>(); list.forEach((x) => freq.set(x.price, (freq.get(x.price) ?? 0) + 1));
    const cashPrice = [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const seen = new Set<string>(); const variants: ImportProduct["variants"] = [];
    for (const x of list) {
      const color = x.color ? colorName.get(normalizeKey(x.color))! : null;
      const combo = `${normalizeKey(x.size)}|${color ?? ""}`;
      if (seen.has(combo) && x.src === "Sale") {
        // Dos piezas de Sale idénticas: una sola variante con el stock sumado (se conserva el primer SKU).
        const prev = variants.find((v) => `${normalizeKey(v.size)}|${v.color ?? ""}` === combo)!;
        prev.stock += x.stock;
        warnings.push(`Sale, fila ${x.line} (${x.name}): es igual a ${prev.sku}; se unieron en una sola variante con el stock sumado.`);
        continue;
      }
      if (seen.has(combo)) { errors.push(`${x.src}, fila ${x.line} (${x.name}): ya hay otra variante con el mismo talle y color. Cambiá el nombre de una de las dos prendas.`); continue; }
      seen.add(combo);
      variants.push({ sku: x.sku, size: x.size, color, price: x.price, stock: x.stock, details: x.details, priceOverride: x.price === cashPrice ? null : x.price });
    }
    const notes = [...new Set(list.map((x) => x.details).filter(Boolean))].join(" / ") || null;
    products.push({ name: first.name, category: first.parent ? "Cintos" : first.category, parent: first.parent, noSurcharge: isSale, syncToWeb: !isSale, notes, cashPrice, variants });
  }

  const cats = [...categories.values()];
  for (const p of products) if (p.parent) { if (!cats.some((c) => normalizeKey(c.name) === "cintos" && c.parent)) cats.push({ name: "Cintos", code: "CIN", parent: p.parent }); }
    else if (!cats.some((c) => !c.parent && normalizeKey(c.name) === normalizeKey(p.category))) cats.push({ name: p.category, code: skuCodeFrom(p.category, 3), parent: null });

  const variants = products.flatMap((p) => p.variants);
  return {
    categories: cats, sizes, colors: colors.map(({ name, key }) => ({ name, key })), products, errors, warnings,
    counts: { products: products.length, variants: variants.length, units: variants.reduce((a, v) => a + v.stock, 0), sale: saleCount },
  };
}
