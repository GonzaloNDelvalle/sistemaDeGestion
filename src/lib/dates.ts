// Fecha y hora en Argentina (UTC−3 todo el año), escritas siempre igual en el servidor y en el navegador
// (toLocaleString da textos distintos según el motor y rompe la hidratación de React).
const p2 = (n: number) => String(n).padStart(2, "0");

/** "11/12/2026 17:50" */
export function fmtAR(iso: string | Date): string {
  const d = new Date(new Date(iso).getTime() - 3 * 3600_000);
  return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}

/** Inicio del día (00:00 hora de Buenos Aires) de hace `back` días, como fecha real. */
export function startOfDayAR(back = 0): Date {
  const ar = new Date(Date.now() - 3 * 3600_000);
  return new Date(Date.UTC(ar.getUTCFullYear(), ar.getUTCMonth(), ar.getUTCDate() - back, 3, 0, 0));
}
