/**
 * Přenos MCP „Streamable HTTP“ (vlna 27, PL26-01) – jeden koncový bod, jen POST, odpověď vždy `application/json` (SSE specifikace
 * dovoluje, ale nevyžaduje; hosting ani brána pak nemusí držet otevřené spojení). Dvě éry protokolu vedle sebe:
 *
 *  – 2026-07-28 (bezstavová): verze v `_meta` každého požadavku a v hlavičkách MCP-Protocol-Version / Mcp-Method / Mcp-Name,
 *    `server/discover`, `resultType`, `ttlMs` a `cacheScope`;
 *  – 2024-11-05 až 2025-11-25: `initialize`, `ping`; relace (Mcp-Session-Id) server nevydává – je bezstavový.
 *
 * Bez závislostí a bez Deno API: tatáž funkce běží v Supabase Edge Functions, v testech i v Node.
 */
import type { Json } from "./tools";
import { noteBug, quiet } from "../w28hlaseni/quiet";

export const MODERN = "2026-07-28";
export const LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;
export const SUPPORTED: readonly string[] = [MODERN, ...LEGACY];
/** nejdelší tělo požadavku [B] – skript 100 tis. znaků v UTF-8 a JSON úniky */
export const BODY_MAX = 512 * 1024;
const META = "io.modelcontextprotocol/";
const LIST_TTL = 3_600_000;

export type Era = "modern" | "legacy";
export type McpHandlers = {
  serverInfo: Json;
  instructions(req: Request): string;
  tools(): Json[];
  /** vysvětlení k nástroji, který tu není (null = neznámý) */
  notHere(name: string, req: Request): string | null;
  known(name: string): boolean;
  call(name: string, args: Json, req: Request): Promise<Json>;
  /** neočekávaná výjimka – nahlásit; odpověď klientovi nese jen obecný text */
  crashed(e: unknown, where: string): void;
  /** adresy webů, ze kterých smí volat prohlížeč (hlavička Origin); bez Origin = serverový klient */
  originOk(origin: string): boolean;
};

const isObj = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);
type RpcId = string | number | null;

const HEAD = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const cors = (origin: string | null): Record<string, string> =>
  origin
    ? { "Access-Control-Allow-Origin": origin, Vary: "Origin", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type, accept, authorization, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id, last-event-id", "Access-Control-Max-Age": "86400" }
    : {};

export const rpcError = (id: RpcId, code: number, message: string, data?: unknown): Json => ({ jsonrpc: "2.0", id, error: { code, message, ...(data === undefined ? {} : { data }) } });

/** hodnota hlavičky Mcp-Name: prosté ASCII, nebo `=?base64?…?=` */
export function headerValue(v: string): string | null {
  const m = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(v.trim());
  if (!m) return v.trim();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)));
  } catch (bug0) {
    noteBug(bug0, "http.headerValue");
    return null;
  }
}

/** tělo s tvrdým stropem – čte se po částech, hlavičce Content-Length se nevěří */
export async function readBody(req: Request, max = BODY_MAX): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  if (!req.body) return "";
  const rd = req.body.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.length;
    if (n > max) {
      await rd.cancel().catch((bug0) => quiet(bug0, "http.readBody", undefined));
      return null;
    }
    parts.push(value);
  }
  const all = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    all.set(p, o);
    o += p.length;
  }
  return new TextDecoder().decode(all);
}

export async function handleMcp(req: Request, h: McpHandlers): Promise<Response> {
  const origin = req.headers.get("origin");
  if (origin !== null && !h.originOk(origin)) return new Response(JSON.stringify(rpcError(null, -32600, "Origin not allowed")), { status: 403, headers: HEAD });
  const base = { ...HEAD, ...cors(origin) };
  const send = (status: number, body: Json | null) => new Response(body === null ? null : JSON.stringify(body), { status, headers: body === null ? { "Cache-Control": "no-store", ...cors(origin) } : base });
  if (req.method === "OPTIONS") return send(204, null);
  if (req.method !== "POST") return new Response(JSON.stringify(rpcError(null, -32600, "Method not allowed: this MCP endpoint accepts only POST")), { status: 405, headers: { ...base, Allow: "POST, OPTIONS" } });
  if (!/^application\/json\b/i.test(req.headers.get("content-type") ?? "")) return send(415, rpcError(null, -32600, "Content-Type must be application/json"));
  const raw = await readBody(req);
  if (raw === null) return send(413, rpcError(null, -32600, `Request body too large (max ${BODY_MAX} bytes)`));
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return send(400, rpcError(null, -32700, "Parse error"));
  }
  if (!isObj(msg) || msg.jsonrpc !== "2.0") return send(400, rpcError(null, -32600, "Invalid Request: a single JSON-RPC 2.0 message is expected"));
  const id: RpcId = typeof msg.id === "string" || typeof msg.id === "number" ? msg.id : null;
  // odpověď klienta (server nic neposílá) a oznámení: přijato bez těla
  if (typeof msg.method !== "string") return "result" in msg || "error" in msg ? send(202, null) : send(400, rpcError(id, -32600, "Invalid Request"));
  if (!("id" in msg)) return send(202, null);
  if (id === null) return send(400, rpcError(null, -32600, "Invalid Request: id must be a string or a number"));

  const method = msg.method;
  const params = isObj(msg.params) ? msg.params : {};
  const meta = isObj(params._meta) ? params._meta : {};
  const bodyVer = meta[`${META}protocolVersion`];
  const headVer = req.headers.get("mcp-protocol-version");
  const modern = typeof bodyVer === "string" || method === "server/discover" || (headVer !== null && !(LEGACY as readonly string[]).includes(headVer) && method !== "initialize");
  if (modern) {
    if (typeof bodyVer === "string" && headVer !== null && headVer !== bodyVer) return send(400, rpcError(id, -32020, "Header MCP-Protocol-Version does not match _meta"));
    const asked = typeof bodyVer === "string" ? bodyVer : headVer;
    if (asked !== null && asked !== MODERN) return send(400, rpcError(id, -32022, "Unsupported protocol version", { supported: SUPPORTED, requested: String(asked).slice(0, 40) }));
    const mismatch = headerMismatch(req, method, params, typeof bodyVer === "string" ? bodyVer : null, headVer);
    if (mismatch) return send(400, rpcError(id, -32020, mismatch));
    // spec 2026-07-28: verze a schopnosti klienta nese každý požadavek
    for (const k of ["protocolVersion", "clientCapabilities"]) if (meta[META + k] === undefined) return send(400, rpcError(id, -32602, `Invalid params: missing _meta["${META}${k}"]`));
  }
  const done = (result: Json) =>
    send(200, { jsonrpc: "2.0", id, result: modern ? { resultType: "complete", ...result, _meta: { ...(isObj(result._meta) ? result._meta : {}), [`${META}serverInfo`]: h.serverInfo } } : result });
  const cache = modern ? { ttlMs: LIST_TTL, cacheScope: "public" } : {};
  const capabilities = { tools: { listChanged: false } };
  try {
    switch (method) {
      case "server/discover":
        return done({ supportedVersions: SUPPORTED, capabilities, serverInfo: h.serverInfo, instructions: h.instructions(req), ...cache });
      case "initialize": {
        if (modern) break;
        const asked = String(params.protocolVersion ?? "");
        return done({ protocolVersion: (LEGACY as readonly string[]).includes(asked) ? asked : LEGACY[0], capabilities, serverInfo: h.serverInfo, instructions: h.instructions(req) });
      }
      case "ping":
        if (modern) break;
        return done({});
      case "tools/list":
        return done({ tools: h.tools(), ...cache });
      case "tools/call": {
        const name = params.name;
        const args = params.arguments ?? {};
        if (typeof name !== "string" || !isObj(args)) return send(modern ? 400 : 200, rpcError(id, -32602, "tools/call: name (string) and arguments (object) are required"));
        if (!h.known(name)) return send(modern ? 400 : 200, rpcError(id, -32602, h.notHere(name, req) ?? `Unknown tool: ${name.slice(0, 60)}`));
        return done(await h.call(name, args, req));
      }
    }
  } catch (e) {
    h.crashed(e, method);
    return send(500, rpcError(id, -32603, "Internal error"));
  }
  return send(modern ? 404 : 200, rpcError(id, -32601, `Method not found: ${method.slice(0, 60)}`));
}

/** nová éra: hlavičky musí souhlasit s tělem (brána podle nich směruje a omezuje) */
function headerMismatch(req: Request, method: string, params: Json, bodyVer: string | null, headVer: string | null): string | null {
  if (bodyVer === null) return null; // chybějící pole _meta řeší handleMcp (-32602)
  if (headVer === null) return "Missing header MCP-Protocol-Version";
  const m = req.headers.get("mcp-method");
  if (m === null) return "Missing header Mcp-Method";
  if (m.trim() !== method) return "Header Mcp-Method does not match the request method";
  if (method === "tools/call") {
    const n = req.headers.get("mcp-name");
    if (n === null) return "Missing header Mcp-Name";
    if (headerValue(n) !== params.name) return "Header Mcp-Name does not match params.name";
  }
  return null;
}
