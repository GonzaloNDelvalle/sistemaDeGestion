import { cronAuthorized } from "@/lib/cron";
import { pruneLog, sendDailySummaryIfDue, sendDiffAlert } from "@/modules/avisos/notify";
import { activeConnection } from "@/modules/conector/client";
import { dispatchPending } from "@/modules/conector/outbox";
import { runReconciliation } from "@/modules/conector/reconcile";

/** Tareas diarias (un solo cron de Vercel): despacha lo pendiente, hace el control de diferencias con la web y avisa si hay algo. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("No autorizado", { status: 401 });
  try { await pruneLog(); } catch (e) { console.error("limpieza de avisos", e); }
  const summary = await sendDailySummaryIfDue().catch((e) => ({ sent: false, reason: String(e) }));
  if (!(await activeConnection())) return Response.json({ skipped: "Conexión con la web apagada", summary });
  const outbox = await dispatchPending(100);
  const recon = await runReconciliation();
  const alert = await sendDiffAlert(recon).catch((e) => ({ sent: false, reason: String(e) }));
  return Response.json({ outbox, reconciliation: recon, alert, summary });
}
