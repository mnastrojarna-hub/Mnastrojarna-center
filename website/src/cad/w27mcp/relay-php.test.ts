/**
 * Předání `/mcp` na webu (public/mcp-predani/index.php) proti skutečnému serveru: PHP z PATH, místní porty, místní příjem
 * hlášení. Na PHP 5.6 hostingu běží tentýž soubor – syntaxi hlídá share-php56.test.ts.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { REMOTE_TOOLS } from "./tools";
import { makeServer } from "./server";

const PHP = spawnSync("php", ["-r", "echo extension_loaded('curl')?1:0;"], { encoding: "utf8" }).stdout === "1";
const ROOT = path.resolve(__dirname, "../../../public/mcp-predani");
const rpc = (method: string, params: object = {}, id: number | string | undefined = 1) => JSON.stringify({ jsonrpc: "2.0", ...(id === undefined ? {} : { id }), method, params });
type Seen = { url: string; headers: http.IncomingHttpHeaders; body: string };

describe.skipIf(!PHP)("předání /mcp přes PHP", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-mcp-php-"));
  const kids: ChildProcess[] = [];
  const servers: http.Server[] = [];
  const reports: { p_report: { code: string; actual: string } }[] = [];
  let seen: Seen[] = [];
  /** náhradní chování serveru pro zkoušky výpadku; null = skutečný server */
  let fake: ((q: http.IncomingMessage, s: http.ServerResponse) => void) | null = null;
  let reportsUp = false;
  let base = "";

  const listen = (f: http.RequestListener) =>
    new Promise<number>((ok) => {
      const s = http.createServer(f);
      servers.push(s);
      s.listen(0, "127.0.0.1", () => ok((s.address() as AddressInfo).port));
    });
  const read = async (q: http.IncomingMessage) => {
    const c: Buffer[] = [];
    for await (const x of q) c.push(x as Buffer);
    return Buffer.concat(c).toString("utf8");
  };
  const php = async (env: Record<string, string>) => {
    const router = path.join(tmp, "router.php");
    fs.writeFileSync(router, `<?php require ${JSON.stringify(path.join(ROOT, "index.php"))};`);
    const port = await listen(() => undefined);
    await new Promise((r) => servers.pop()!.close(r));
    const p = spawn("php", ["-S", `127.0.0.1:${port}`, router], { env: { ...process.env, ...env }, stdio: "ignore" });
    kids.push(p);
    const url = `http://127.0.0.1:${port}/mcp`;
    for (let i = 0; i < 100; i++) {
      if (await fetch(url, { method: "OPTIONS" }).then((r) => r.status === 204, () => false)) return url;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error("php nenaběhlo");
  };
  const post = (body: string, headers: Record<string, string> = {}, url = base) => fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body });

  beforeAll(async () => {
    const handle = makeServer({ version: "zkouska", reportUrl: null, site: "http://127.0.0.1:9" });
    const up = await listen(async (q, s) => {
      const body = await read(q);
      seen.push({ url: q.url!, headers: q.headers, body });
      if (fake) return fake(q, s);
      const r = await handle(new Request(`http://127.0.0.1${q.url}`, { method: q.method, headers: q.headers as Record<string, string>, ...(q.method === "POST" ? { body } : {}) }));
      s.writeHead(r.status, Object.fromEntries(r.headers));
      s.end(Buffer.from(await r.arrayBuffer()));
    });
    const rep = await listen(async (q, s) => {
      const b = JSON.parse(await read(q));
      if (reportsUp) reports.push(b);
      s.writeHead(reportsUp ? 200 : 503, { "content-type": "application/json" });
      s.end(JSON.stringify({ id: b.p_request_id }));
    });
    const env = { MN_MCP_TARGET: `http://127.0.0.1:${up}/functions/v1/mcad-mcp`, MN_MCP_REPORT: `http://127.0.0.1:${rep}/r` };
    base = await php({ ...env, MN_MCP_DATA: path.join(tmp, "data") });
  }, 30_000);
  afterAll(async () => {
    for (const k of kids) k.kill();
    for (const s of servers) s.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("starší i nová éra protokolu projdou až k výsledku nástroje", async () => {
    const init = await (await post(rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "x", version: "1" } }))).json();
    expect(init.result.protocolVersion).toBe("2025-11-25");
    expect((await post(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }))).status).toBe(202);
    const old = await (await post(rpc("tools/call", { name: "kontrola_zapisu", arguments: { script: "kvádr 10 20 30", lang: "cs" } }, "a1"))).json();
    expect(old.id).toBe("a1");
    expect(old.result.structuredContent).toMatchObject({ ok: true, verified: false });
    const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "x", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} };
    const now = await (await post(rpc("tools/list", { _meta: meta }), { "MCP-Protocol-Version": "2026-07-28", "Mcp-Method": "tools/list" })).json();
    expect(now.result.resultType).toBe("complete");
    expect(now.result.tools).toHaveLength(REMOTE_TOOLS.length);
  });

  it("server dostane jen povolené hlavičky a otisk sítě, ne adresu, cookies ani přihlášení", async () => {
    seen = [];
    await post(rpc("ping"), { cookie: "a=b", authorization: "Bearer tajne", "x-forwarded-for": "10.1.2.3", "x-mcad-source": "0000000000000000", "x-cizi": "1", host: "evil.example" });
    const h = seen[0].headers;
    expect(h["x-mcad-source"]).toMatch(/^[0-9a-f]{16}$/);
    expect(h["x-mcad-source"]).not.toBe("0000000000000000");
    for (const k of ["cookie", "authorization", "x-forwarded-for", "x-cizi"]) expect(h[k]).toBeUndefined();
    expect(h.host).toMatch(/^127\.0\.0\.1:/);
  });

  it("cílovou adresu nejde požadavkem změnit (žádná otevřená proxy)", async () => {
    seen = [];
    await post(rpc("ping"), {}, `${base}/../../x?url=http://169.254.169.254/&MN_MCP_TARGET=http://169.254.169.254/`);
    expect(seen.map((x) => x.url)).toEqual(["/functions/v1/mcad-mcp"]);
  });

  it("přesměrování serveru se nesleduje, cizí odpověď se klientovi nepřepošle", async () => {
    seen = [];
    fake = (_q, s) => (s.writeHead(302, { location: "/jinam" }), s.end("<html>tajna stranka</html>"));
    const r = await post(rpc("ping", {}, 7));
    fake = null;
    expect(r.status).toBe(503);
    const t = await r.text();
    expect(t).not.toContain("tajna");
    expect(JSON.parse(t)).toMatchObject({ id: 7, error: { code: -32000 } });
    expect(seen).toHaveLength(1);
  });

  it("velké tělo 413, cizí web 403, GET 405, prohlížeč jde na stránku pro asistenty", async () => {
    seen = [];
    expect((await post("x".repeat(600_000))).status).toBe(413);
    expect((await post(rpc("ping"), { origin: "https://evil.example" })).status).toBe(403);
    expect(seen).toHaveLength(0);
    const g = await fetch(base, { headers: { accept: "text/event-stream" } });
    expect([g.status, g.headers.get("allow")]).toEqual([405, "POST, OPTIONS"]);
    const b = await fetch(base, { headers: { accept: "text/html" }, redirect: "manual" });
    expect([b.status, b.headers.get("location")]).toEqual([302, "/cad/asistenti/"]);
  });

  it("GET ?stav říká pravdu o běžícím i neběžícím serveru", async () => {
    expect(await (await fetch(`${base}?stav`)).json()).toMatchObject({ ok: true, relay: true, version: "zkouska", tools: REMOTE_TOOLS.length });
    fake = (_q, s) => (s.writeHead(404, { "content-type": "application/json" }), s.end('{"code":"NOT_FOUND"}'));
    expect(await (await fetch(`${base}?stav`)).json()).toMatchObject({ ok: false, relay: true, http: 404, error: "http-404" });
    fake = null;
  });

  it("výpadek: hlášení bez obsahu požadavku počká, až příjem poběží, a každý druh jde jednou", async () => {
    fake = (_q, s) => (s.writeHead(500), s.end("boom"));
    for (let i = 0; i < 3; i++) expect((await post(rpc("tools/call", { name: "start", arguments: { title: "tajna zakazka" } }))).status).toBe(503);
    fake = null;
    expect(reports).toHaveLength(0); // příjem také neběží
    reportsUp = true;
    const f = path.join(tmp, "data/hlaseni.json");
    for (let i = 0; i < 4; i++) {
      const j = JSON.parse(fs.readFileSync(f, "utf8"));
      fs.writeFileSync(f, JSON.stringify({ ...j, next: 0 })); // čas do dalšího pokusu
      await post(rpc("ping"));
      await new Promise((r) => setTimeout(r, 300));
    }
    expect(reports.map((r) => r.p_report.code).sort()).toEqual(["mcp.relay.http-302", "mcp.relay.http-500"]);
    expect(JSON.stringify(reports)).not.toContain("tajna");
  });

  it("limit z jedné sítě: 429 s dobou čekání", async () => {
    const url = await php({ MN_MCP_TARGET: "http://127.0.0.1:9/", MN_MCP_LIMIT: "3", MN_MCP_DATA: path.join(tmp, "data2") });
    const st: number[] = [];
    // limit platí na celou minutu: i když sada padne na její přelom, aspoň do jedné minuty přijdou víc než tři
    for (let i = 0; i < 7; i++) st.push((await post(rpc("ping"), {}, url)).status);
    expect(st.filter((x) => x === 429).length).toBeGreaterThanOrEqual(1);
    expect(st[0]).toBe(503);
  });
});
