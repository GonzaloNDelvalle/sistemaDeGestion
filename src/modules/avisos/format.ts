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
  brand: string; day: string; url: string; color?: string;
  salesCount: number; salesTotal: number; byChannel: { name: string; count: number; total: number }[];
  refunded: number; returnsToCheck: number;
  outOfStock: number; lowStock: number; lowList: { name: string; size: string; stock: number }[];
  webToReview: number;
};

const dayLabel = (iso: string) => iso.split("-").reverse().join("/");

// Mismo estilo que los mails de la tienda: fondo blanco, logo centrado con línea fina, título liviano en mayúsculas
// con letras espaciadas, volanta en el color de marca y botón oscuro. Tablas y estilos en línea para que lo lea cualquier casilla.
const FONT = "'Helvetica Neue',Helvetica,Arial,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif";
const C = { ink: "#1c1917", body: "#57534e", muted: "#78716c", faint: "#a8a29e", line: "#e7e5e4", soft: "#fafaf9" };
const safeColor = (c?: string) => (c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : "#3d2105");

type Shell = { brand: string; url: string; color?: string; eyebrow: string; title: string; preview: string; body: string; button?: { label: string; href: string } };

/** Estructura común de todos los mails del sistema. */
export function emailShell(m: Shell): string {
  const color = safeColor(m.color), base = m.url.replace(/\/+$/, "");
  const btn = m.button
    ? `<tr><td align="center" style="padding:36px 0 0"><a href="${esc(m.button.href)}" style="display:inline-block;background:${C.ink};color:#fff;text-decoration:none;font-size:11px;font-weight:600;letter-spacing:.28em;text-transform:uppercase;padding:16px 36px">${esc(m.button.label)}</a></td></tr>` : "";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(m.title)}</title></head>
<body style="margin:0;padding:48px 16px;background:#fff;font-family:${FONT};color:${C.ink}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(m.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto"><tbody>
<tr><td align="center" style="padding-bottom:36px;border-bottom:1px solid ${C.line}"><a href="${esc(base)}" style="text-decoration:none"><img src="${esc(base)}/logo.png" alt="${esc(m.brand)}" width="88" height="45" style="display:inline-block;border:0"></a></td></tr>
<tr><td align="center" style="padding:40px 0 8px"><div style="font-size:10px;font-weight:600;letter-spacing:.3em;text-transform:uppercase;color:${color}">${esc(m.eyebrow)}</div>
<h1 style="margin:14px 0 0;font-size:22px;font-weight:300;letter-spacing:.08em;text-transform:uppercase;color:${C.ink};line-height:1.35">${esc(m.title)}</h1></td></tr>
<tr><td style="padding-top:24px;font-size:14px;font-weight:300;line-height:1.7;color:${C.body}">${m.body}</td></tr>
${btn}
<tr><td align="center" style="padding-top:48px"><div style="border-top:1px solid ${C.line};padding-top:24px;font-size:10px;letter-spacing:.24em;text-transform:uppercase;color:${C.faint}">${esc(m.brand)}</div>
<div style="margin-top:10px;font-size:11px;font-weight:300;color:${C.faint}">Aviso automático del sistema de gestión</div></td></tr>
</tbody></table></body></html>`;
}

const sectionTitle = (t: string, color: string) => `<div style="margin:28px 0 8px;font-size:10px;font-weight:600;letter-spacing:.24em;text-transform:uppercase;color:${color}">${esc(t)}</div>`;
const row = (left: string, right = "") => `<tr><td style="padding:10px 0;border-bottom:1px solid ${C.line};font-size:14px;color:${C.body}">${esc(left)}</td><td align="right" style="padding:10px 0;border-bottom:1px solid ${C.line};font-size:14px;font-weight:600;color:${C.ink};white-space:nowrap">${esc(right)}</td></tr>`;
const table = (rows: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tbody>${rows}</tbody></table>`;
const stat = (label: string, value: string) => `<td width="49%" align="center" style="padding:18px 8px;background:${C.soft};border:1px solid ${C.line}"><div style="font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:${C.muted}">${esc(label)}</div><div style="margin-top:6px;font-size:24px;font-weight:300;color:${C.ink}">${esc(value)}</div></td>`;

export function buildSummaryEmail(d: SummaryData): { subject: string; html: string; text: string } {
  const color = safeColor(d.color);
  const lines: string[] = [];
  lines.push(d.salesCount ? `Ventas: ${d.salesCount} por ${ars(d.salesTotal)}` : "Hoy no hubo ventas.");
  for (const c of d.byChannel) lines.push(`  · ${c.name}: ${c.count} (${ars(c.total)})`);
  if (d.refunded > 0) lines.push(`Dinero devuelto: ${ars(d.refunded)}`);
  if (d.returnsToCheck) lines.push(`Devoluciones para recibir y revisar: ${d.returnsToCheck}`);
  if (d.outOfStock || d.lowStock) lines.push(`Stock: ${d.outOfStock} agotadas y ${d.lowStock} con stock bajo`);
  for (const l of d.lowList.slice(0, 10)) lines.push(`  · ${l.name} (${l.size}): quedan ${l.stock}`);
  if (d.webToReview) lines.push(`Ventas o avisos de la web para revisar: ${d.webToReview}`);
  const subject = `${d.brand}: resumen del ${dayLabel(d.day)}`;
  const text = [subject, "", ...lines, "", `Abrir el sistema: ${d.url}`].join("\n");

  let body = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tbody><tr>${stat("Ventas", String(d.salesCount))}<td width="12" style="font-size:0;line-height:0">&nbsp;</td>${stat("Vendido", ars(d.salesTotal))}</tr></tbody></table>`;
  if (!d.salesCount) body += `<p style="margin:20px 0 0;text-align:center;color:${C.muted}">Hoy no hubo ventas.</p>`;
  if (d.byChannel.length) body += sectionTitle("Por canal", color) + table(d.byChannel.map((c) => row(`${c.name} · ${c.count} ${c.count === 1 ? "venta" : "ventas"}`, ars(c.total))).join(""));
  const pend: string[] = [];
  if (d.refunded > 0) pend.push(row("Dinero devuelto", ars(d.refunded)));
  if (d.returnsToCheck) pend.push(row("Devoluciones para recibir y revisar", String(d.returnsToCheck)));
  if (d.webToReview) pend.push(row("Avisos o ventas de la web para revisar", String(d.webToReview)));
  if (pend.length) body += sectionTitle("Para revisar", color) + table(pend.join(""));
  if (d.outOfStock || d.lowStock) {
    body += sectionTitle("Stock", color) + table(row("Prendas agotadas", String(d.outOfStock)) + row("Con stock bajo", String(d.lowStock)) + d.lowList.slice(0, 10).map((l) => row(`${l.name} (${l.size})`, `quedan ${l.stock}`)).join(""));
  }
  const html = emailShell({ brand: d.brand, url: d.url, color, eyebrow: "Resumen diario", title: dayLabel(d.day), preview: d.salesCount ? `${d.salesCount} ventas por ${ars(d.salesTotal)}` : "Hoy no hubo ventas", body, button: { label: "Abrir el sistema", href: d.url } });
  return { subject, html, text };
}

export type DiffSummary = { brand: string; status: string; diffCount: number; error?: string; stockDiffs: number; missingInWeb: number; unknownInSystem: number; ordersWithoutSale: number; failedEvents: number; url: string; color?: string };

export function buildDiffEmail(d: DiffSummary): { subject: string; html: string; text: string } {
  const color = safeColor(d.color);
  const parts: string[] = [];
  if (d.error) parts.push(`El control no pudo correr: ${d.error}`);
  if (d.stockDiffs) parts.push(`${d.stockDiffs} prendas con stock distinto entre el sistema y la web`);
  if (d.missingInWeb) parts.push(`${d.missingInWeb} productos del sistema que faltan en la web`);
  if (d.unknownInSystem) parts.push(`${d.unknownInSystem} productos de la web que el sistema no conoce`);
  if (d.ordersWithoutSale) parts.push(`${d.ordersWithoutSale} órdenes pagadas sin venta en el sistema`);
  if (d.failedEvents) parts.push(`${d.failedEvents} avisos con la web que fallaron`);
  const subject = d.status === "ERROR" ? `${d.brand}: el control diario con la web falló` : `${d.brand}: ${d.diffCount} ${d.diffCount === 1 ? "diferencia" : "diferencias"} con la web`;
  const text = [subject, "", ...parts.map((p) => `· ${p}`), "", `Detalle: ${d.url}`].join("\n");
  const body = `<p style="margin:0 0 12px;text-align:center">${d.status === "ERROR" ? "El control diario con la web no pudo completarse." : "El control diario encontró diferencias entre el sistema y la web."}</p>${table(parts.map((p) => row(p)).join(""))}<p style="margin:20px 0 0;text-align:center;font-size:12px;color:${C.faint}">El control solo avisa: no corrige nada solo.</p>`;
  const html = emailShell({ brand: d.brand, url: d.url.replace(/\/ajustes\/?$/, ""), color, eyebrow: "Control con la web", title: d.status === "ERROR" ? "El control falló" : `${d.diffCount} ${d.diffCount === 1 ? "diferencia" : "diferencias"}`, preview: subject, body, button: { label: "Ver el detalle", href: d.url } });
  return { subject, html, text };
}
