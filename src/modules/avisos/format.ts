// Armado de los avisos: funciones puras (sin base ni red) para poder probarlas.

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ars = (n: number) => "$ " + Math.round(n).toLocaleString("es-AR");

/** Día de Argentina (UTC−3) como "2026-12-15". */
export function dayKeyAR(now: Date = new Date()): string {
  return new Date(now.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
}
/** Hora de Argentina (0–23). */
export function hourAR(now: Date = new Date()): number {
  return new Date(now.getTime() - 3 * 3600_000).getUTCHours();
}
/** El resumen diario sale una vez por día, desde la hora elegida en Ajustes. */
export function summaryDue(now: Date, hour: number, alreadySentToday: boolean): boolean {
  return !alreadySentToday && hourAR(now) >= hour;
}

export type SummaryData = {
  brand: string; day: string;
  salesCount: number; salesTotal: number; byChannel: { name: string; count: number; total: number }[];
  refunded: number; returnsToCheck: number;
  outOfStock: number; lowStock: number; lowList: { name: string; size: string; stock: number }[];
  webToReview: number;
};

const dayLabel = (iso: string) => iso.split("-").reverse().join("/");

export function buildSummaryEmail(d: SummaryData): { subject: string; html: string; text: string } {
  const lines: string[] = [];
  lines.push(d.salesCount ? `Ventas: ${d.salesCount} por ${ars(d.salesTotal)}` : "Hoy no hubo ventas.");
  for (const c of d.byChannel) lines.push(`  · ${c.name}: ${c.count} (${ars(c.total)})`);
  if (d.refunded > 0) lines.push(`Dinero devuelto: ${ars(d.refunded)}`);
  if (d.returnsToCheck) lines.push(`Devoluciones para recibir y revisar: ${d.returnsToCheck}`);
  if (d.outOfStock || d.lowStock) lines.push(`Stock: ${d.outOfStock} agotadas y ${d.lowStock} con stock bajo`);
  for (const l of d.lowList.slice(0, 10)) lines.push(`  · ${l.name} (${l.size}): quedan ${l.stock}`);
  if (d.webToReview) lines.push(`Ventas o avisos de la web para revisar: ${d.webToReview}`);
  const subject = `${d.brand}: resumen del ${dayLabel(d.day)}`;
  const text = [subject, "", ...lines].join("\n");
  const li = lines.map((l) => (l.startsWith("  · ") ? `<li style="margin-left:18px;list-style:disc">${esc(l.slice(4))}</li>` : `<p style="margin:10px 0 2px">${esc(l)}</p>`)).join("");
  const html = `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;color:#2b1a0a"><h2 style="margin:0 0 4px">${esc(d.brand)}</h2><div style="color:#7a6a58;margin-bottom:12px">Resumen del ${dayLabel(d.day)}</div>${li}</div>`;
  return { subject, html, text };
}

export type DiffSummary = { brand: string; status: string; diffCount: number; error?: string; stockDiffs: number; missingInWeb: number; unknownInSystem: number; ordersWithoutSale: number; failedEvents: number; url: string };

export function buildDiffEmail(d: DiffSummary): { subject: string; html: string; text: string } {
  const parts: string[] = [];
  if (d.error) parts.push(`El control no pudo correr: ${d.error}`);
  if (d.stockDiffs) parts.push(`${d.stockDiffs} prendas con stock distinto entre el sistema y la web`);
  if (d.missingInWeb) parts.push(`${d.missingInWeb} productos del sistema que faltan en la web`);
  if (d.unknownInSystem) parts.push(`${d.unknownInSystem} productos de la web que el sistema no conoce`);
  if (d.ordersWithoutSale) parts.push(`${d.ordersWithoutSale} órdenes pagadas sin venta en el sistema`);
  if (d.failedEvents) parts.push(`${d.failedEvents} avisos con la web que fallaron`);
  const subject = d.status === "ERROR" ? `${d.brand}: el control diario con la web falló` : `${d.brand}: ${d.diffCount} ${d.diffCount === 1 ? "diferencia" : "diferencias"} con la web`;
  const text = [subject, "", ...parts.map((p) => `· ${p}`), "", `Detalle: ${d.url}`].join("\n");
  const html = `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;color:#2b1a0a"><h2 style="margin:0 0 8px">${esc(subject)}</h2><ul>${parts.map((p) => `<li>${esc(p)}</li>`).join("")}</ul><p><a href="${esc(d.url)}">Ver el detalle en Ajustes → Conexión web</a></p><p style="color:#7a6a58;font-size:13px">El control solo avisa: no corrige nada solo.</p></div>`;
  return { subject, html, text };
}
