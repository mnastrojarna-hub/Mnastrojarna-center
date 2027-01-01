/**
 * Rozhraní HTTP výpočetního serveru (SV28-01). Bez přihlášení odpoví jen zdravotní stav a podepsaný odkaz na jeden soubor.
 *
 *   GET  /healthz                     běží, oddělení úloh, verze
 *   GET  /v1/me                       kdo jsem a kolik minut zbývá
 *   POST /v1/uploads                  tělo = soubor, hlavička X-File-Name (procentové kódování)
 *   POST /v1/jobs                     { script | tool + input, files, after, formats, strict, lang, minutes }
 *   GET  /v1/jobs · /v1/jobs/ID?wait=s
 *   POST /v1/jobs/ID/cancel · DELETE /v1/jobs/ID
 *   GET  /v1/jobs/ID/files/N · /preview · /protocol
 *   GET  /v1/load                     měření zatížení (vlastní klíč)
 *   POST /mcp                         jen v plném režimu MCP
 */
import { timingSafeEqual } from "node:crypto";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { Limiter } from "../src/cad/w27mcp/limits";
import { hashOf } from "./auth";
import { fileRefs, mcpCall } from "./mcp";
import { Refused, specOf, type Service } from "./service";
import type { Job } from "./store";
import { FAULT, langOf, SAY } from "./texts";
import { jobJson, MIME, previewOf, readLink } from "./view";

const JSON_MAX = 48 * 1048576;
const PER_MIN = { source: { max: 600, windowMs: 60_000 }, login: { max: 30, windowMs: 60_000 } };
const HEAD = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };

const send = (res: ServerResponse, status: number, body: unknown, more: Record<string, string> = {}) => {
  const b = Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  res.writeHead(status, { ...HEAD, "Content-Type": typeof body === "string" ? "text/plain; charset=utf-8" : "application/json; charset=utf-8", "Content-Length": String(b.length), ...more });
  res.end(b);
};
async function readBody(req: IncomingMessage, max: number): Promise<Buffer> {
  const parts: Buffer[] = [];
  let n = 0;
  for await (const p of req as AsyncIterable<Buffer>) {
    n += p.length;
    if (n > max) throw new Refused("size");
    parts.push(p);
  }
  return Buffer.concat(parts);
}
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(hashOf(a)), Buffer.from(hashOf(b)));

export function makeHttp(s: Service, version: string, mcpWaitMs?: number): http.Server {
  const limit = new Limiter();
  const { c } = s;

  const file = async (res: ServerResponse, j: Job, n: number, inline = false) => {
    const f = j.outs[n];
    if (!f || (f.inner && !f.preview)) throw new Refused("gone");
    const name = encodeURIComponent(f.name.split("/").pop()!).replace(/['()*]/g, (x) => `%${x.charCodeAt(0).toString(16)}`);
    res.writeHead(200, { ...HEAD, "Content-Type": MIME[f.format] ?? "application/octet-stream", "Content-Length": String(f.bytes), "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${name}`, "Content-Security-Policy": "sandbox; default-src 'none'" });
    for (const p of s.store.parts(j, `vystup-${n}`)) {
      if (res.destroyed) return;
      if (!res.write(p)) await new Promise<void>((done) => {
        const end = () => (res.off("drain", end), res.off("close", end), done());
        res.on("drain", end).on("close", end);
      });
    }
    res.end();
  };

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url ?? "/", "http://x");
    const p = url.pathname;
    const lang = langOf(req.headers["accept-language"]);
    const src = (c.trustProxy && String(req.headers["x-forwarded-for"] ?? "").split(",").pop()!.trim()) || req.socket.remoteAddress || "?";
    const origin = req.headers.origin;
    if (origin && c.origins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Expose-Headers", "Content-Disposition, WWW-Authenticate");
      if (req.method === "OPTIONS") {
        res.writeHead(204, { "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS", "Access-Control-Allow-Headers": "authorization, content-type, x-file-name, accept-language, mcp-protocol-version, mcp-method, mcp-name", "Access-Control-Max-Age": "86400" });
        return void res.end();
      }
    }
    const is = (m: string, path: string) => req.method === m && p === path;
    if (is("GET", "/healthz")) return send(res, 200, { ok: true, version, isolation: s.isolation, auth: c.auth, mcp: c.mcp, uptime_s: Math.round((Date.now() - s.started) / 1000) });
    if (limit.hit(`a|${src}`, PER_MIN.source, Date.now())) throw new Refused("busy");
    if (req.method === "GET" && p.startsWith("/d/")) {
      const l = readLink(c.masterKey, p.slice(3));
      const j = l && s.jobs.get(l.id);
      return j ? file(res, j, l.n) : send(res, 404, SAY.link[lang]);
    }
    const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1] ?? null;
    if (is("GET", "/v1/load")) {
      if (!c.loadKey || !token || !same(token, c.loadKey)) throw new Refused("login");
      const from = url.searchParams.get("from") ?? "";
      return send(res, 200, { version, now: s.load.sample(s.now(), false), limits: { slots: c.slots, per_firm: c.perFirm, memory_mb: c.memoryMB, job_mb: c.jobMemMB }, history: s.load.history.filter((x) => x.at > from) });
    }
    // zkoušení klíčů: po třiceti neplatných za minutu se ten samý zdroj chvíli neobslouží
    const who = await s.who(token).catch((e) => {
      if (e instanceof Refused && e.code === "login" && token && limit.hit(`l|${src}`, PER_MIN.login, Date.now())) throw new Refused("busy");
      throw e;
    });
    if (p === "/mcp" && c.mcp) {
      const body = req.method === "POST" ? new Uint8Array(await readBody(req, 1048576)) : undefined;
      const gone = new AbortController();
      res.on("close", () => gone.abort());
      const r = await mcpCall(s, version, token!, who, c.origins, mcpWaitMs)(new Request(`http://x${p}`, { method: req.method, headers: req.headers as Record<string, string>, body, signal: gone.signal }));
      const out = Buffer.from(await r.arrayBuffer());
      res.writeHead(r.status, { ...Object.fromEntries(r.headers), "Content-Length": String(out.length) });
      return void res.end(out);
    }
    if (is("GET", "/v1/me")) return send(res, 200, { user: who.user, minutes_left: who.minutes, file_mb: who.fileMB === null ? c.uploadMB : Math.min(c.uploadMB, who.fileMB), keep_hours: c.keepHours });
    if (is("POST", "/v1/uploads")) {
      let name: string;
      try {
        name = decodeURIComponent(String(req.headers["x-file-name"] ?? ""));
      } catch {
        throw new Refused("name");
      }
      const u = await s.upload(who, name, req);
      return send(res, 201, { id: u.id, name: u.name, bytes: u.bytes, expires: new Date(u.expires).toISOString() });
    }
    if (is("GET", "/v1/jobs")) return send(res, 200, { jobs: s.list(who).map((j) => jobJson(j, s, lang)) });
    if (is("POST", "/v1/jobs")) {
      let b: Record<string, unknown>;
      try {
        b = JSON.parse((await readBody(req, JSON_MAX)).toString()) as Record<string, unknown>;
      } catch (e) {
        if (e instanceof Refused) throw e;
        throw new Refused("input", "JSON");
      }
      if (!b || typeof b !== "object" || Array.isArray(b)) throw new Refused("input", "JSON");
      if (b.minutes !== undefined && !(typeof b.minutes === "number" && b.minutes >= 1)) throw new Refused("input", "minutes");
      const j = await s.submit(token!, who, { spec: specOf({ lang, ...b }), files: fileRefs(b.files), ...(b.after !== undefined ? { after: String(b.after) } : {}), ...(b.minutes ? { minutes: b.minutes as number } : {}) });
      return send(res, 201, jobJson(j, s, lang), { Location: `/v1/jobs/${j.id}` });
    }
    const m = /^\/v1\/jobs\/([^/]+)(?:\/(cancel|preview|protocol|files\/(\d{1,5})))?$/.exec(p);
    if (!m) throw new Refused("gone");
    const j = s.find(who, m[1]);
    const what = m[3] !== undefined ? "file" : (m[2] ?? "");
    if (req.method === "GET" && what === "") {
      const w = Math.min(60, Math.max(0, Number(url.searchParams.get("wait") ?? 0) || 0));
      const gone = new AbortController();
      res.on("close", () => gone.abort());
      await s.wait(j, w * 1000, gone.signal);
      return send(res, 200, jobJson(j, s, lang));
    }
    if (req.method === "POST" && what === "cancel") {
      s.cancel(j);
      await s.wait(j, 10_000);
      return send(res, 200, jobJson(j, s, lang));
    }
    if (req.method === "DELETE" && what === "") {
      await s.remove(j);
      return send(res, 200, { deleted: true });
    }
    if (req.method !== "GET") throw new Refused("gone");
    if (!j.ended) throw new Refused("state");
    if (what === "protocol") return send(res, 200, j.text ?? "");
    return file(res, j, what === "preview" ? previewOf(j) : Number(m[3]), what === "preview");
  };

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      const lang = langOf(req.headers["accept-language"]);
      if (!(e instanceof Refused) && (req.destroyed || res.destroyed)) return; // klient odešel uprostřed přenosu
      const f = e instanceof Refused ? FAULT[e.code] : null;
      if (!f) s.crash("http", e);
      if (res.headersSent) return void res.destroy();
      const more: Record<string, string> = e instanceof Refused && e.code === "login" ? { "WWW-Authenticate": 'Bearer realm="MCAD"' } : {};
      // nedočtené tělo: spojení zavřít, ať se zbytek nečte
      if (!req.complete) more.Connection = "close";
      send(res, f?.status ?? 500, { error: { code: e instanceof Refused ? e.code : "server", text: f ? `${f[lang]}${(e as Refused).detail ? `: ${(e as Refused).detail}` : ""}` : SAY.internal[lang] } }, more);
    });
  });
  server.requestTimeout = 15 * 60_000;
  server.headersTimeout = 20_000;
  return server;
}
