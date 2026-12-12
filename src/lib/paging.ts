/** Lee `?page=` de la URL y lo deja entre 1 y la última página. */
export function pageOf(raw: string | string[] | undefined, total: number, size: number) {
  const n = Math.max(1, Math.floor(Number(Array.isArray(raw) ? raw[0] : raw)) || 1);
  const pages = Math.max(1, Math.ceil(total / size));
  return { page: Math.min(n, pages), pages };
}
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
export const STOCK_PAGE = 50;
export const PRODUCT_PAGE = 30;
export const CUSTOMER_PAGE = 40;
export const COMPRAS_PAGE = 30;
export const COSTOS_PAGE = 40;
