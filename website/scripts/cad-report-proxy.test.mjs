/**
 * Vlna 25 kolo 3: skript fronty hlášení použije proxy z prostředí (HTTPS_PROXY / https_proxy) – podvržená proxy na
 * 127.0.0.1 ověří, že požadavek šel přes ni (CONNECT na hostitele projektu) a nesl čtecí token. Nic neodchází ven:
 * proxy tunel sama ukončí (TLS s vlastním certifikátem, odpověď RPC `[]`), referenční projekt je vymyšlený a pojistka
 * `--require` v dětském procesu odmítne každé síťové spojení jinam než na podvrženou proxy.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import tls from "node:tls";
import { fileURLToPath } from "node:url";
import { ensureEnvProxy, httpsProxyFromEnv } from "./cad-report-proxy.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, "cad-report-queue.mjs");
const REF = "testtesttesttesttest"; // vymyšlený projekt (20 znaků) – nikdy skutečný
const TOKEN = "t".repeat(40);
const hasOpenssl = spawnSync("openssl", ["version"], { encoding: "utf8" }).status === 0;

/** podvržená proxy: CONNECT → 200, pak sama TLS server s vlastním certifikátem a HTTP odpovědí RPC */
async function fakeProxy(key, cert) {
  const seen = { connects: [], requests: [], proxyAuth: [] };
  const api = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen.requests.push({ method: req.method, url: req.url, host: req.headers.host, token: req.headers["x-cad-reader-token"], apikey: req.headers.apikey, body });
      res.writeHead(200, { "content-type": "application/json" });
      res.end("[]");
    });
  });
  const srv = net.createServer((sock) => {
    let buf = "";
    const onData = (c) => {
      buf += c.toString("latin1");
      const end = buf.indexOf("\r\n\r\n");
      if (end < 0) return;
      sock.off("data", onData);
      const [line, ...hdrs] = buf.slice(0, end).split("\r\n");
      const [method, target] = line.split(" ");
      seen.connects.push(`${method} ${target}`);
      const auth = hdrs.find((h) => /^proxy-authorization:/i.test(h));
      if (auth) seen.proxyAuth.push(auth.split(":").slice(1).join(":").trim());
      if (method !== "CONNECT") {
        sock.end("HTTP/1.1 405 Method Not Allowed\r\n\r\n");
        return;
      }
      sock.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      const t = new tls.TLSSocket(sock, { isServer: true, key, cert });
      api.emit("connection", t);
    };
    sock.on("data", onData);
    sock.on("error", () => undefined);
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  return { seen, port: srv.address().port, close: () => new Promise((r) => srv.close(r)) };
}

function setup() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cad-proxy-"));
  const key = path.join(tmp, "k.pem");
  const cert = path.join(tmp, "c.pem");
  const r = spawnSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert, "-days", "1", "-subj", `/CN=${REF}.supabase.co`, "-addext", `subjectAltName=DNS:${REF}.supabase.co`], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  // pojistka: dětský proces se smí spojit jen s podvrženou proxy (GUARD_PORT) – jinak výjimka
  const guard = path.join(tmp, "guard.cjs");
  fs.writeFileSync(guard, `const net = require("node:net");
const orig = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...a) {
  let o = a[0];
  if (Array.isArray(o)) o = o[0];
  if (typeof o !== "object" || o === null) o = { port: a[0], host: a[1] };
  if (!o.path) {
    const host = String(o.host ?? "localhost");
    if (!/^(127\\.0\\.0\\.1|localhost|::1)$/.test(host) || Number(o.port) !== Number(process.env.GUARD_PORT)) throw new Error("guard: blocked " + host + ":" + o.port);
  }
  return orig.apply(this, a);
};
`);
  const dir = path.join(tmp, "fronta");
  fs.mkdirSync(dir, { mode: 0o700 });
  return { tmp, key: fs.readFileSync(key), cert: fs.readFileSync(cert), certFile: cert, guard, dir };
}

/** spustí skript fronty jako dítě; prostředí jen to nutné (žádné skutečné proxy ani tokeny stroje) */
function runQueue(env, args = []) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { env: { PATH: process.env.PATH, HOME: os.tmpdir(), ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (c) => (out += c));
    child.stderr.on("data", (c) => (err += c));
    child.on("close", (code) => resolve({ code, out, err }));
  });
}

test("httpsProxyFromEnv a ensureEnvProxy: bez proxy přímo, s proxy znovuspuštění s NODE_USE_ENV_PROXY=1 (bez undici)", async () => {
  assert.equal(httpsProxyFromEnv({}), "");
  assert.equal(httpsProxyFromEnv({ https_proxy: "http://127.0.0.1:9" }), "http://127.0.0.1:9");
  assert.deepEqual(await ensureEnvProxy({ env: {} }), { mode: "direct" });
  assert.deepEqual(await ensureEnvProxy({ env: { HTTPS_PROXY: "http://x:1", NODE_USE_ENV_PROXY: "1" } }), { mode: "node-env" });
  const calls = [];
  const noUndici = async () => {
    throw new Error("not installed");
  };
  const r = await ensureEnvProxy({ env: { HTTPS_PROXY: "http://x:1" }, argv: ["node", "/s.mjs", "--day", "2026-12-11"], execArgv: [], importer: noUndici, spawn: (bin, a, o) => (calls.push({ bin, a, env: o.env }), { status: 3 }) });
  assert.deepEqual(r, { mode: "reexec", status: 3 });
  assert.deepEqual(calls[0].a, ["/s.mjs", "--day", "2026-12-11"]);
  assert.equal(calls[0].env.NODE_USE_ENV_PROXY, "1");
  // balík undici k dispozici → globální dispečer v tomtéž procesu
  let set = null;
  class EnvHttpProxyAgent {}
  const r2 = await ensureEnvProxy({ env: { https_proxy: "http://x:1" }, importer: async () => ({ EnvHttpProxyAgent, setGlobalDispatcher: (d) => (set = d) }) });
  assert.deepEqual(r2, { mode: "undici" });
  assert.ok(set instanceof EnvHttpProxyAgent);
});

for (const varName of ["HTTPS_PROXY", "https_proxy"]) {
  test(`čtení fronty přes podvrženou proxy (${varName}): CONNECT na projekt, token v tunelu, fronta zapsána`, { skip: !hasOpenssl && "openssl chybí" }, async () => {
    const s = setup();
    const px = await fakeProxy(s.key, s.cert);
    try {
      const r = await runQueue({
        [varName]: `http://u:p@127.0.0.1:${px.port}`,
        NODE_EXTRA_CA_CERTS: s.certFile,
        NODE_OPTIONS: `--require ${s.guard}`,
        GUARD_PORT: String(px.port),
        CAD_FEEDBACK_PROJECT_REF: REF,
        CAD_FEEDBACK_READER_TOKEN: TOKEN,
        CAD_FEEDBACK_DIR: s.dir,
      });
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /Počet 0/);
      assert.deepEqual(px.seen.connects, [`CONNECT ${REF}.supabase.co:443`]);
      assert.equal(px.seen.proxyAuth[0], `Basic ${Buffer.from("u:p").toString("base64")}`);
      assert.equal(px.seen.requests.length, 1);
      assert.equal(px.seen.requests[0].url, "/rest/v1/rpc/cad_agent_report_queue_token");
      assert.equal(px.seen.requests[0].token, TOKEN);
      assert.match(px.seen.requests[0].apikey, /^sb_publishable_/);
      assert.ok(fs.existsSync(path.join(s.dir, "queue.json")));
      assert.doesNotMatch(r.out + r.err, /u:p@|127\.0\.0\.1/); // adresa proxy (s heslem) se nevypisuje
    } finally {
      await px.close();
      fs.rmSync(s.tmp, { recursive: true, force: true });
    }
  });
}

test("pojistka testu: bez proxy dětský proces nikam nepřipojí (žádný přímý požadavek ven)", { skip: !hasOpenssl && "openssl chybí" }, async () => {
  const s = setup();
  try {
    const r = await runQueue({ NODE_OPTIONS: `--require ${s.guard}`, GUARD_PORT: "1", CAD_FEEDBACK_PROJECT_REF: REF, CAD_FEEDBACK_READER_TOKEN: TOKEN, CAD_FEEDBACK_DIR: s.dir });
    assert.equal(r.code, 1);
    assert.match(r.err, /nepodařilo načíst/);
    assert.equal(fs.existsSync(path.join(s.dir, "queue.json")), false);
  } finally {
    fs.rmSync(s.tmp, { recursive: true, force: true });
  }
});
