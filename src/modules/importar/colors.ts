// Sugerencia de color de muestra a partir del nombre (la dueña puede cambiarla antes de importar).
const BASE: [RegExp, string][] = [
  [/negro/, "#1c1917"], [/blanco|offwhite/, "#f5f2ec"], [/crema/, "#efe3c8"], [/beige/, "#d6bf9b"], [/chocolate|mocca|moka/, "#4b2e1e"],
  [/arena/, "#d9c3a0"], [/camel|dulce de leche/, "#b98a56"], [/oxido/, "#9c4a2b"], [/butter|maiz/, "#f1e3a1"], [/celeste/, "#a9cde8"],
  [/azul/, "#2f5d8a"], [/gris/, "#9a9a9a"], [/cherry/, "#8c1c2b"], [/bronce/, "#a1703c"], [/dorado/, "#c9a227"], [/plateado/, "#c0c0c0"],
  [/turquesa/, "#3aa6a0"], [/vison/, "#8a7566"], [/wash/, "#c9b99f"], [/rayado/, "#6b4a38"],
];
export function guessHex(name: string): string {
  const k = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // En un color compuesto ("Negro con arena") manda la primera palabra reconocida
  let best: { at: number; hex: string } | null = null;
  for (const [re, hex] of BASE) { const m = re.exec(k); if (m && (!best || m.index < best.at)) best = { at: m.index, hex }; }
  return best?.hex ?? "#cccccc";
}
