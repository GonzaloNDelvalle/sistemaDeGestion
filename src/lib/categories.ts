import { normalizeKey } from "./text";

/** Largos máximos que acepta la web (contrato del conector): si el sistema deja escribir más, la web rechaza el envío. */
export const WEB_LIMITS = { category: 100, size: 20, color: 50, productName: 200 } as const;

export interface CategoryRow {
  id: string;
  name: string;
  parentId: string | null;
  /** Cantidad de productos cargados directo en esta categoría. */
  products: number;
}

export interface CategoryNode {
  id: string;
  name: string;
  products: number;
  /** No se puede borrar: tiene productos o subcategorías. */
  used: boolean;
  children: CategoryNode[];
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "es");

/** "Accesorios › Cintos" para una subcategoría, el nombre solo para una principal. */
export function categoryLabel(c: { name: string; parent?: { name: string } | null }): string {
  return c.parent ? `${c.parent.name} › ${c.name}` : c.name;
}

/** Un solo nivel, igual que la web: cada principal con sus subcategorías debajo, todo ordenado por nombre. */
export function buildCategoryTree(rows: readonly CategoryRow[]): CategoryNode[] {
  const ids = new Set(rows.map((r) => r.id));
  const isRoot = (r: CategoryRow) => !r.parentId || !ids.has(r.parentId);
  const leaf = (r: CategoryRow): CategoryNode => ({ id: r.id, name: r.name, products: r.products, used: r.products > 0, children: [] });
  return rows
    .filter(isRoot)
    .map((r) => {
      const children = rows.filter((c) => c.parentId === r.id).map(leaf).sort(byName);
      return { ...leaf(r), used: r.products > 0 || children.length > 0, children };
    })
    .sort(byName);
}

/** Filtro de productos por categoría: elegir una principal incluye los productos de sus subcategorías. */
export function categoryWhere(categoryId: string | null | undefined) {
  return categoryId ? { OR: [{ categoryId }, { category: { parentId: categoryId } }] } : {};
}

/** Revisa dónde queda una categoría nueva, renombrada o movida. Devuelve el error para mostrar, o null si está bien. */
export function checkCategoryPlacement(
  rows: readonly CategoryRow[],
  target: { id: string | null; name: string; parentId: string | null },
): string | null {
  if (target.parentId) {
    if (target.parentId === target.id) return "Una categoría no puede estar dentro de sí misma";
    const parent = rows.find((r) => r.id === target.parentId);
    if (!parent) return "La categoría principal elegida no existe";
    if (parent.parentId) return "Solo hay un nivel de subcategorías: elegí una categoría principal";
    if (target.id && rows.some((r) => r.parentId === target.id)) return "Esta categoría tiene subcategorías: no puede pasar a ser subcategoría";
  }
  const key = normalizeKey(target.name);
  const clash = rows.some((r) => r.id !== target.id && (r.parentId ?? null) === target.parentId && normalizeKey(r.name) === key);
  return clash ? "Ya existe una categoría con ese nombre en ese lugar" : null;
}
