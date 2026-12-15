import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { signatureOf } from "./signing";

export const API = "/api/connector/v1";

/** La clave compartida vive solo en el entorno (32 bytes o más). */
export function connectorSecret(): string | null {
  const s = process.env.CONNECTOR_SECRET?.trim();
  return s && s.length >= 32 ? s : null;
}

export type ConnConfig = { baseUrl: string; secret: string };

/** Configuración lista para usar, o null si la conexión está apagada o incompleta. */
export async function activeConnection(client: Pick<typeof db, "connection"> = db): Promise<ConnConfig | null> {
  const c = await client.connection.findUnique({ where: { id: "main" } });
  const secret = connectorSecret();
  if (!c || !c.isEnabled || c.type !== "OL" || !c.baseUrl || !secret) return null;
  return { baseUrl: c.baseUrl.replace(/\/+$/, ""), secret };
}

export type WebReply =
  | { kind: "http"; status: number; body: unknown }
  | { kind: "network"; error: string };

/** Pedido firmado a la web. Nunca lanza: un corte de red vuelve como `network`. */
export async function webRequest(cfg: ConnConfig, method: "GET" | "POST" | "PUT", path: string, body?: unknown, opts: { eventId?: string; timeoutMs?: number } = {}): Promise<WebReply> {
  const route = `${API}${path}`;
  const raw = method === "GET" ? "" : JSON.stringify(body ?? {});
  const ts = Math.floor(Date.now() / 1000);
  const signed = method === "GET" ? route : raw;
  try {
    const res = await fetch(cfg.baseUrl + route, {
      method,
      headers: {
        "content-type": "application/json",
        "x-connector-timestamp": String(ts),
        "x-connector-event-id": opts.eventId ?? randomUUID(),
        "x-connector-signature": signatureOf(cfg.secret, ts, signed),
      },
      body: method === "GET" ? undefined : raw,
      signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
      cache: "no-store",
    });
    const text = await res.text();
    let json: unknown = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text.slice(0, 300) }; }
    return { kind: "http", status: res.status, body: json };
  } catch (e) {
    return { kind: "network", error: e instanceof Error ? e.message : "sin respuesta" };
  }
}

export const errorOf = (r: WebReply): string => {
  if (r.kind === "network") return `Sin respuesta de la web (${r.error})`;
  const b = r.body as { error?: { code?: string; message?: string } } | null;
  return `HTTP ${r.status}${b?.error ? `: ${b.error.code ?? ""} ${b.error.message ?? ""}` : ""}`.trim();
};
