import { describe, expect, test } from "vitest";
import { WEB_LIMITS, buildCategoryTree, categoryLabel, categoryWhere, checkCategoryPlacement } from "./categories";

const rows = [
  { id: "acc", name: "Accesorios", parentId: null, products: 0 },
  { id: "cin", name: "Cintos", parentId: "acc", products: 10 },
  { id: "aro", name: "Aros", parentId: "acc", products: 0 },
  { id: "ves", name: "Vestidos", parentId: null, products: 19 },
  { id: "den", name: "Denim", parentId: null, products: 21 },
];

describe("categoryLabel", () => {
  test("una principal muestra solo su nombre", () => {
    expect(categoryLabel({ name: "Vestidos", parent: null })).toBe("Vestidos");
  });
  test("una subcategoría muestra la principal y la sub", () => {
    expect(categoryLabel({ name: "Cintos", parent: { name: "Accesorios" } })).toBe("Accesorios › Cintos");
  });
});

describe("buildCategoryTree", () => {
  test("ordena las principales y pone sus subcategorías debajo, también ordenadas", () => {
    const tree = buildCategoryTree(rows);
    expect(tree.map((c) => c.name)).toEqual(["Accesorios", "Denim", "Vestidos"]);
    expect(tree[0].children.map((c) => c.name)).toEqual(["Aros", "Cintos"]);
    expect(tree[1].children).toEqual([]);
  });
  test("una principal está en uso si tiene productos propios o subcategorías", () => {
    const tree = buildCategoryTree(rows);
    expect(tree.find((c) => c.id === "acc")!.used).toBe(true);
    expect(tree.find((c) => c.id === "den")!.used).toBe(true);
    expect(tree[0].children.find((c) => c.id === "aro")!.used).toBe(false);
  });
  test("una subcategoría cuya principal no existe se muestra como principal", () => {
    const tree = buildCategoryTree([{ id: "x", name: "Sueltos", parentId: "borrada", products: 1 }]);
    expect(tree.map((c) => c.name)).toEqual(["Sueltos"]);
  });
});

describe("categoryWhere", () => {
  test("sin categoría no filtra", () => {
    expect(categoryWhere(null)).toEqual({});
  });
  test("una categoría incluye sus subcategorías", () => {
    expect(categoryWhere("acc")).toEqual({ OR: [{ categoryId: "acc" }, { category: { parentId: "acc" } }] });
  });
});

describe("checkCategoryPlacement", () => {
  test("se puede crear una principal o una sub de una principal", () => {
    expect(checkCategoryPlacement(rows, { id: null, name: "Bolsos", parentId: null })).toBeNull();
    expect(checkCategoryPlacement(rows, { id: null, name: "Shorts", parentId: "den" })).toBeNull();
  });
  test("solo hay un nivel: no se cuelga de una subcategoría", () => {
    expect(checkCategoryPlacement(rows, { id: null, name: "Finos", parentId: "cin" })).toMatch(/un nivel/);
  });
  test("una principal con subcategorías no se puede pasar a sub", () => {
    expect(checkCategoryPlacement(rows, { id: "acc", name: "Accesorios", parentId: "ves" })).toMatch(/subcategorías/);
  });
  test("no se puede colgar de sí misma", () => {
    expect(checkCategoryPlacement(rows, { id: "den", name: "Denim", parentId: "den" })).toMatch(/sí misma/);
  });
  test("la principal elegida tiene que existir", () => {
    expect(checkCategoryPlacement(rows, { id: null, name: "X", parentId: "nada" })).toMatch(/no existe/);
  });
  test("no repite nombre en el mismo lugar, sin importar mayúsculas ni acentos", () => {
    expect(checkCategoryPlacement(rows, { id: null, name: "cintos", parentId: "acc" })).toMatch(/Ya existe/);
    expect(checkCategoryPlacement(rows, { id: null, name: "VESTÍDOS", parentId: null })).toMatch(/Ya existe/);
  });
  test("el mismo nombre en otro lugar está permitido, y renombrarse a sí misma también", () => {
    expect(checkCategoryPlacement(rows, { id: null, name: "Cintos", parentId: null })).toBeNull();
    expect(checkCategoryPlacement(rows, { id: "cin", name: "CINTOS", parentId: "acc" })).toBeNull();
  });
});

describe("WEB_LIMITS", () => {
  test("coinciden con los largos máximos que acepta la web", () => {
    expect(WEB_LIMITS).toEqual({ category: 100, size: 20, color: 50, productName: 200 });
  });
});
