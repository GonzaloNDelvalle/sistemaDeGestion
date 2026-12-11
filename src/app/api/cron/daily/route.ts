import { cronAuthorized } from "@/lib/cron";
import { activeConnection } from "@/modules/conector/client";
import { dispatchPending } from "@/modules/conector/outbox";
import { runReconciliation } from "@/modules/conector/reconcile";

/** Tareas diarias (un solo cron de Vercel): despacha lo pendiente y hace el control de diferencias con la web. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("No autorizado", { status: 401 });
  if (!(await activeConnection())) return Response.json({ skipped: "Conexión con la web apagada" });
  const outbox = await dispatchPending(100);
  const recon = await runReconciliation();
  return Response.json({ outbox, reconciliation: recon });
}
