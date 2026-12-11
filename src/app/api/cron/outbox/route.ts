import { cronAuthorized } from "@/lib/cron";
import { dispatchPending } from "@/modules/conector/outbox";

/** Reintenta los envíos pendientes a la web. Lo llama un cron externo cada 1 a 5 minutos. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("No autorizado", { status: 401 });
  return Response.json(await dispatchPending(100));
}
