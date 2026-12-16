import { after, type NextRequest } from "next/server";
import { notifyStockChange, notifyWebIssue, notifyWebSale } from "@/modules/avisos/notify";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { connectorSecret } from "@/modules/conector/client";
import { processInbound } from "@/modules/conector/inbound";
import { verifySignature } from "@/modules/conector/signing";

const reply = (status: number, body: unknown) => Response.json(body, { status });
const bad = (status: number, code: string, message: string) => reply(status, { error: { code, message } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Eventos que manda la web (order.paid, order.refunded, order.paid_without_stock). Firmados y con id único. */
export async function POST(req: NextRequest) {
  const secret = connectorSecret();
  if (!secret) return bad(503, "INTERNAL", "El conector no está configurado en este sistema.");
  const conn = await db.connection.findUnique({ where: { id: "main" } });
  if (!conn?.isEnabled) return bad(503, "INTERNAL", "La conexión con la web está apagada.");

  const raw = await req.text();
  const v = verifySignature({ secret, timestamp: req.headers.get("x-connector-timestamp"), signature: req.headers.get("x-connector-signature"), signedText: raw });
  if (v !== "ok") return bad(401, v, v === "STALE_TIMESTAMP" ? "La hora del pedido difiere más de 5 minutos." : "Firma inválida.");

  const eventId = req.headers.get("x-connector-event-id") ?? "";
  if (!UUID.test(eventId)) return bad(400, "INVALID_PAYLOAD", "Falta un X-Connector-Event-Id válido.");
  let payload: { type?: string } & Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch { return bad(400, "INVALID_PAYLOAD", "El cuerpo no es JSON."); }
  if (!payload || typeof payload.type !== "string") return bad(400, "INVALID_PAYLOAD", "Falta el tipo de evento.");

  // Idempotencia: un evento ya procesado devuelve el mismo resultado guardado
  const seen = await db.integrationEvent.findUnique({ where: { eventId } });
  if (seen?.response != null && seen.httpStatus != null) return reply(seen.httpStatus, seen.response);
  if (!seen) {
    try { await db.integrationEvent.create({ data: { direction: "IN", type: payload.type, eventId, payload: payload as Prisma.InputJsonValue, attempts: 1 } }); }
    catch { /* otro pedido igual llegó a la vez: se procesa igual, los handlers son idempotentes */ }
  }

  try {
    const out = await processInbound(payload.type, payload, eventId);
    const status = out.status === 200 ? (out.review ? "NEEDS_REVIEW" : "PROCESSED") : out.status >= 500 ? "PENDING" : "NEEDS_REVIEW";
    await db.integrationEvent.updateMany({
      where: { eventId },
      data: out.status >= 500
        ? { lastError: JSON.stringify(out.body).slice(0, 300) }
        : { status, httpStatus: out.status, response: out.body as Prisma.InputJsonValue, lastError: out.status === 200 ? null : JSON.stringify(out.body).slice(0, 300) },
    });
    if (out.status === 200) {
      const body = out.body as { saleId?: string; duplicate?: boolean; returnId?: string };
      if (payload.type === "order.paid" && body.saleId && !body.duplicate) after(async () => {
        await notifyWebSale(body.saleId!);
        const lines = await db.saleLine.findMany({ where: { saleId: body.saleId }, select: { variantId: true } });
        await notifyStockChange(lines.map((l) => l.variantId));
      });
      else if (payload.type === "order.paid_without_stock") after(() => notifyWebIssue(`nostock:${eventId}`, "Una orden se pagó en la web sin stock: hay que resolverla."));
      else if (payload.type === "order.refunded" && out.review) after(() => notifyWebIssue(`refund:${eventId}`, "Llegó un reintegro o contracargo de la web para revisar."));
    }
    return reply(out.status, out.body);
  } catch (e) {
    console.error("connector inbound", e);
    await db.integrationEvent.updateMany({ where: { eventId }, data: { lastError: e instanceof Error ? e.message.slice(0, 300) : "error" } });
    return bad(500, "INTERNAL", "No se pudo procesar el evento.");
  }
}
