// Web simulada que cumple el contrato del conector (docs/conector.md, sección 5). Sirve para probar el sistema sin la web real:
import "dotenv/config";
//   CONNECTOR_SECRET=<32+ caracteres> pnpm exec tsx scripts/mock-web.ts   (puerto 4599)
import { createServer, type Server } from "node:http";
import { verifySignature } from "../src/modules/conector/signing";

type Variant = { stock: number; reserved: number; active: boolean };
export type MockWeb = {
  server: Server; port: number; down: boolean; stocks: Map<string, Variant>; calls: { method: string; path: string; body: unknown; eventId: string }[];
  orders: Record<string, unknown>[]; close: () => Promise<void>;
};

export function startMockWeb(port: number, secret: string): Promise<MockWeb> {
  const stocks = new Map<string, Variant>();
  const seen = new Map<string, { status: number; body: unknown }>();
  const mock: MockWeb = { server: null as unknown as Server, port, down: false, stocks, calls: [], orders: [], close: async () => { await new Promise((r) => mock.server.close(r)); } };
  const items = (skus?: string[]) => [...stocks].filter(([k]) => !skus || skus.includes(k)).map(([sku, v]) => ({ sku, stock: v.stock, reservedStock: v.reserved, isActive: v.active }));

  mock.server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks).toString("utf8");
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    const send = (status: number, body: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
    const fail = (status: number, code: string, message: string, details?: unknown) => send(status, { error: { code, message, details } });
    if (mock.down) return fail(503, "INTERNAL", "caída simulada");
    const v = verifySignature({ secret, timestamp: req.headers["x-connector-timestamp"] as string, signature: req.headers["x-connector-signature"] as string, signedText: req.method === "GET" ? url.pathname + url.search : raw });
    if (v !== "ok") return fail(401, v, "firma inválida");
    const eventId = String(req.headers["x-connector-event-id"] ?? "");
    const route = url.pathname.replace("/api/connector/v1", "");
    const body = raw ? JSON.parse(raw) : null;
    mock.calls.push({ method: req.method ?? "", path: route, body, eventId });
    if (req.method !== "GET" && seen.has(eventId)) { const s = seen.get(eventId)!; return send(s.status, s.body); }
    const done = (status: number, b: unknown) => { if (req.method !== "GET") seen.set(eventId, { status, body: b }); send(status, b); };

    if (req.method === "POST" && (route === "/stock/take" || route === "/stock/adjust")) {
      const take = route === "/stock/take";
      const lines = body.lines as { sku: string; quantity?: number; delta?: number }[];
      const missing = lines.filter((l) => !stocks.has(l.sku));
      if (missing.length) return done(404, { error: { code: "UNKNOWN_SKU", message: "SKU inexistente", details: missing.map((m) => ({ sku: m.sku })) } });
      const bad = lines.filter((l) => { const s = stocks.get(l.sku)!; const d = take ? -(l.quantity ?? 0) : (l.delta ?? 0); return s.stock + d < (take ? s.reserved : s.reserved); });
      if (bad.length) return done(409, { error: { code: take ? "INSUFFICIENT_STOCK" : "BELOW_RESERVED", message: "Stock insuficiente", details: bad.map((l) => ({ sku: l.sku, requested: l.quantity ?? l.delta, available: stocks.get(l.sku)!.stock - stocks.get(l.sku)!.reserved })) } });
      for (const l of lines) stocks.get(l.sku)!.stock += take ? -(l.quantity ?? 0) : (l.delta ?? 0);
      return done(200, { lines: lines.map((l) => ({ sku: l.sku, stock: stocks.get(l.sku)!.stock, reservedStock: stocks.get(l.sku)!.reserved })) });
    }
    if (req.method === "PUT" && route.startsWith("/products/")) {
      const key = decodeURIComponent(route.slice("/products/".length));
      const vs = body.variants as { sku: string; isActive: boolean }[];
      for (const x of vs) { const cur = stocks.get(x.sku); if (cur) cur.active = x.isActive; else stocks.set(x.sku, { stock: 0, reserved: 0, active: x.isActive }); }
      return done(200, { productId: `web-${key}`, variants: vs.map((x) => ({ sku: x.sku, variantId: `wv-${x.sku}` })) });
    }
    if (req.method === "GET" && route === "/stock") return send(200, { items: items((url.searchParams.get("skus") ?? "").split(",").filter(Boolean)), generatedAt: new Date().toISOString() });
    if (req.method === "GET" && route === "/stock/snapshot") return send(200, { items: items(), generatedAt: new Date().toISOString() });
    if (req.method === "GET" && route === "/orders") return send(200, { orders: mock.orders });
    return fail(404, "INVALID_PAYLOAD", `ruta desconocida ${route}`);
  });
  return new Promise((resolve) => mock.server.listen(port, "127.0.0.1", () => resolve(mock)));
}

if (process.argv[1]?.endsWith("mock-web.ts")) {
  const secret = process.env.CONNECTOR_SECRET ?? "";
  if (secret.length < 32) throw new Error("Falta CONNECTOR_SECRET (32 caracteres o más)");
  startMockWeb(4599, secret).then((m) => console.log(`Web simulada en http://127.0.0.1:${m.port}`));
}
