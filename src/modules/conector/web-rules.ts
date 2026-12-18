/** La web exige color en cada variante (y al menos una variante): si falta, rechaza el producto entero. */
export function sendableToWeb(p: { variants: readonly { colorId: string | null }[] }): boolean {
  return p.variants.length > 0 && p.variants.every((v) => v.colorId !== null);
}
