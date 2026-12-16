import { cronAuthorized } from "@/lib/cron";
import { sendDailySummaryIfDue } from "@/modules/avisos/notify";
import { dispatchPending } from "@/modules/conector/outbox";

/** Reintenta los envíos pendientes a la web y, si es la hora elegida en Ajustes, manda el resumen diario. Lo llama un cron externo cada 1 a 5 minutos. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("No autorizado", { status: 401 });
  const outbox = await dispatchPending(100);
  let summary: unknown = null;
  try { summary = await sendDailySummaryIfDue(); } catch (e) { console.error("resumen diario", e); summary = { sent: false, reason: "error" }; }
  return Response.json({ ...(outbox as object), summary });
}
