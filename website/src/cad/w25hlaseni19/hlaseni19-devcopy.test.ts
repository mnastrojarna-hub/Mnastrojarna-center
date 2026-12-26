/**
 * Vlna 25 kolo 19 (stopa hlaseni, N19-01 P0): únik hlášení ze zkoušek do skutečného příjmu.
 *
 * Reprodukce (před opravou): svazek CLI uvnitř checkoutu repozitáře, `kit claude` + `start` s `MNCAD_REPORT_URL` na
 * loopback a HOME A, pak hák Stop bez `MNCAD_REPORT_URL` s HOME B → podpis snímku ve značce nesedí → adresa z prostředí →
 * výchozí příjem (v netguard.log `DENY fetch <projekt>.supabase.co`; bez netguardu by hlášení odešla).
 * Ověření bez opravy: `H19_CLI=<svazek ze základu>/mncad.mjs H19_NETGUARD=<netguard ze základu> npx vitest run …` → testy
 * „vývojová kopie“ a „CONNECT“ selžou.
 * Síť: jen loopback; každý podproces má netguard (NODE_OPTIONS) a vlastní NETGUARD_LOG. Syntetická deska, neutrální texty.
 */
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { nodeReportTarget } from "../auto-report";
import { CAD_ISSUE_ENDPOINT, submitCadIssue, type CadIssueRequest } from "../issue-report";
import { lockedReportTarget } from "../w25f/job-report-lock";
import { checkoutAbove, detectDevCopy } from "./dev-copy";
import { devCopyBlock, isRealFetch, setDevCopy } from "./dev-copy-state";
import { inputTransport } from "./report-input";

const WEB = path.resolve(__dirname, "../../..");
const NETGUARD = process.env.H19_NETGUARD ?? path.join(WEB, "scripts", "netguard.mjs");
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");
const DEF = CAD_ISSUE_ENDPOINT;
const DEF_HOST = new URL(DEF).hostname;
const req: CadIssueRequest = { p_request_id: "6d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d", p_report: { kind: "friction", source: "cli", version: "1.0.0", operation: "syntetická zkouška", expected: "nic", actual: "nic" } };

let tmp = "";
beforeAll(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-h19-")));
});
afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});
afterEach(() => {
  setDevCopy(null);
  vi.unstubAllGlobals();
});

/** strom „checkoutu“: scripts/netguard.mjs + src/cad/issue-report.ts */
const fakeCheckout = (root: string) => {
  fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(root, "src", "cad"), { recursive: true });
  fs.writeFileSync(path.join(root, "scripts", "netguard.mjs"), "// zástupný\n");
  fs.writeFileSync(path.join(root, "src", "cad", "issue-report.ts"), "// zástupný\n");
};

describe("N19-01a rozpoznání vývojové kopie", () => {
  it("svazek v checkoutu (i ve website/ pod kořenem) = vývojová kopie; npm / stažený svazek ne", () => {
    const co = path.join(tmp, "repo", "website");
    fakeCheckout(co);
    const inCo = path.join(co, "public", "cad", "cli", "mncad.mjs");
    expect(checkoutAbove(inCo)).toBe(co);
    expect(checkoutAbove(pathToFileURL(inCo).href)).toBe(co);
    expect(checkoutAbove(path.join(tmp, "repo", "tools", "x.mjs"))).toBe(co); // kořen repozitáře nad website/
    expect(detectDevCopy(inCo, {})).toMatch(/^checkout /);
    const npm = path.join(tmp, "uzivatel", "node_modules", "mncad", "mncad.mjs");
    expect(checkoutAbove(npm)).toBeNull();
    expect(detectDevCopy(npm, {})).toBeNull();
    expect(detectDevCopy(path.join(tmp, "Stazene", "mncad.mjs"), {})).toBeNull();
    expect(detectDevCopy(npm, { VITEST: "true" })).toBe("vitest");
    // jen jeden ze dvou souborů nestačí
    const half = path.join(tmp, "half");
    fs.mkdirSync(path.join(half, "scripts"), { recursive: true });
    fs.writeFileSync(path.join(half, "scripts", "netguard.mjs"), "");
    expect(checkoutAbove(path.join(half, "cli", "mncad.mjs"))).toBeNull();
  });

  it("skutečný fetch Node a netguard poznán, podvržený ne", () => {
    expect(isRealFetch(globalThis.fetch)).toBe(true);
    expect(isRealFetch(vi.fn())).toBe(false);
    expect(isRealFetch(async () => new Response("x"))).toBe(false);
    const marked = Object.defineProperty(async () => new Response("x"), Symbol.for("mncad.netguard"), { value: true });
    expect(isRealFetch(marked)).toBe(true);
  });
});

describe("N19-01a pojistka v cíli a v odeslání", () => {
  it("vývojová kopie: výchozí příjem → jen fronta s důvodem; vlastní loopback dál; bez stavu beze změny", () => {
    expect(nodeReportTarget({}, { version: "1.0.0", defaultUrl: DEF })).toEqual({ url: DEF }); // pravý uživatel
    setDevCopy("checkout /repo/website");
    expect(devCopyBlock()).toBe("checkout /repo/website");
    expect(nodeReportTarget({}, { version: "1.0.0", defaultUrl: DEF })).toEqual({ url: null, reason: expect.stringContaining("vývojová kopie") });
    expect(nodeReportTarget({ MNCAD_REPORT_CHECKOUT: "1", MNCAD_REPORT: "1" }, { version: "1.0.0", defaultUrl: DEF })).toMatchObject({ url: null, reason: expect.stringContaining("MNCAD_REPORT_URL") });
    expect(nodeReportTarget({ MNCAD_REPORT_URL: "http://127.0.0.1:9/r" }, { version: "1.0.0", defaultUrl: DEF })).toEqual({ url: "http://127.0.0.1:9/r" });
  });

  it("podvržený fetch v testu (injektovaný) = beze změny i ve vývojové kopii", () => {
    setDevCopy("vitest");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ id: req.p_request_id })));
    expect(devCopyBlock()).toBeNull();
    expect(nodeReportTarget({}, { version: "1.0.0", defaultUrl: DEF })).toEqual({ url: DEF });
  });

  it("snímek ve značce s výchozím příjmem (podpis nesedí i sedí) se z vývojové kopie neuplatní", () => {
    setDevCopy("checkout /repo/website");
    const job = { v: 1, job: "Z20261220-test", kind: "model", out: "/x", file: "/x/a.mncad", started: "2026-12-20T00:00:00Z", report: { off: false, url: DEF, ownUrl: null }, seal: "neplatny" } as never;
    const t = lockedReportTarget({}, { version: "1.0.0", defaultUrl: DEF }, job);
    expect(t.locked).toBe(true);
    expect(t.violations).toContain("marker-report");
    expect(t.target).toEqual({ url: null, reason: expect.stringContaining("vývojová kopie") });
  });

  it("submitCadIssue z vývojové kopie se skutečným fetch: odmítne dřív, než otevře spojení; injektovaný fetch projde", async () => {
    const seen: unknown[] = [];
    const orig = net.Socket.prototype.connect;
    net.Socket.prototype.connect = function (this: net.Socket, ...a: unknown[]) {
      seen.push(a[0]);
      return (orig as (...x: unknown[]) => net.Socket).apply(this, a);
    } as typeof orig;
    try {
      setDevCopy("checkout /repo/website");
      await expect(submitCadIssue(req)).rejects.toThrow(/vývojová kopie/);
      await expect(submitCadIssue(req, { endpoint: DEF })).rejects.toThrow(/vývojová kopie/);
      expect(seen).toEqual([]);
      const f = vi.fn(async () => Response.json({ id: req.p_request_id }));
      await expect(submitCadIssue(req, { fetch: f as unknown as typeof fetch })).resolves.toEqual({ id: req.p_request_id });
      expect(f).toHaveBeenCalledOnce();
    } finally {
      net.Socket.prototype.connect = orig;
    }
  });

  it("report --input: MNCAD_REPORT_URL (loopback) se použije, cizí adresa ne", () => {
    expect(inputTransport({ MNCAD_REPORT_URL: "http://127.0.0.1:9/r" })).toEqual({ endpoint: "http://127.0.0.1:9/r" });
    expect(inputTransport({ MNCAD_REPORT_URL: "https://evil.example/r" })).toEqual({});
    expect(inputTransport({})).toEqual({});
  });
});

/** prostředí podprocesu: netguard, vlastní log, bez testovacích proměnných (jako vnější shell zkoušky) */
const childEnv = (log: string, extra: Record<string, string | undefined>): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: WASM, MNCAD_FONTS: FONTS, MNCAD_LANG: "cs", NODE_OPTIONS: `--import ${pathToFileURL(NETGUARD).href}`, NETGUARD_LOG: log };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "CLAUDECODE", "MNCAD_REPORT", "MNCAD_REPORT_URL", "MNCAD_REPORT_CHECKOUT", "CI", "NODE_ENV", "MNCAD_E2E", "CODEX_SANDBOX", "CODEX_HOME"]) delete e[k];
  for (const [k, v] of Object.entries(extra)) if (v === undefined) delete e[k];
    else e[k] = v;
  return e;
};

describe("N19-01c hák Stop bez MNCAD_REPORT_URL s jiným HOME", () => {
  let bundle = "";
  beforeAll(async () => {
    bundle = path.join(tmp, "svazek", "mncad.mjs");
    fs.mkdirSync(path.dirname(bundle), { recursive: true });
    if (process.env.H19_CLI) fs.copyFileSync(process.env.H19_CLI, bundle);
    else {
      const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
      await build.bundle({ outFile: bundle });
    }
  }, 300_000);

  /** distribuce (svazek + package.json + agent-kit) v `dir`; zkouška jako v kole 18 → netguard.log a fronta */
  const scenario = (dir: string) => {
    fs.mkdirSync(dir, { recursive: true });
    const cli = path.join(dir, "mncad.mjs");
    fs.copyFileSync(bundle, cli);
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "mncad", version: "0.1.0-h19test" }));
    fs.cpSync(path.join(WEB, "public", "cad", "agent-kit"), path.join(dir, "agent-kit"), { recursive: true });
    const P = path.join(path.dirname(dir), `projekt-${path.basename(dir)}`);
    fs.mkdirSync(path.join(P, "homeA"), { recursive: true });
    fs.mkdirSync(path.join(P, "homeB"), { recursive: true });
    const log = path.join(P, "netguard.log");
    const a = { HOME: path.join(P, "homeA"), MNCAD_REPORT_URL: "http://127.0.0.1:9/" };
    expect(spawnSync(process.execPath, [cli, "kit", "claude"], { cwd: P, env: childEnv(log, a), encoding: "utf8" }).status).toBe(0);
    expect(spawnSync(process.execPath, [cli, "start", "model", "Deska", "--out", "mncad-out"], { cwd: P, env: childEnv(log, a), encoding: "utf8" }).status).toBe(0);
    const hook = spawnSync(process.execPath, [path.join(P, ".claude", "hooks", "mncad-stop.mjs")], {
      cwd: P,
      env: childEnv(log, { HOME: path.join(P, "homeB") }), // vnější shell: bez MNCAD_REPORT_URL, jiný HOME
      input: JSON.stringify({ cwd: P, stop_hook_active: false, last_assistant_message: "hotovo" }),
      encoding: "utf8",
      timeout: 120_000,
    });
    expect(hook.status).toBe(0);
    const ng = fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "";
    const q = JSON.parse(fs.readFileSync(path.join(P, "mncad-out", "mncad-reports.json"), "utf8")) as { queue: { request: CadIssueRequest }[] };
    const status = spawnSync(process.execPath, [cli, "report", "--status", "--out", "mncad-out"], { cwd: P, env: childEnv(log, { HOME: path.join(P, "homeB") }), encoding: "utf8" });
    return { ng, codes: q.queue.map((x) => x.request.p_report.code), status: status.stdout + status.stderr };
  };

  it("vývojová kopie (svazek v checkoutu): žádný požadavek mimo loopback, hlášení zůstanou ve frontě s důvodem", () => {
    const co = path.join(tmp, "repo2", "website");
    fakeCheckout(co);
    const r = scenario(path.join(co, "public", "cad", "cli"));
    expect(r.ng).not.toMatch(/DENY/); // před opravou: DENY fetch <projekt>.supabase.co
    expect(r.codes).toContain("kit.report-disabled"); // zámek zakázky nahlásil změnu adresy – ve frontě, neodešlo
    expect(r.status).toMatch(/vývojová kopie: skutečný příjem vypnut, nastav MNCAD_REPORT_URL/);
  }, 300_000);

  it("pravý uživatel (svazek mimo checkout, jako npx / stažený mncad.mjs): beze změny – hlásí na výchozí příjem", () => {
    const r = scenario(path.join(tmp, "uzivatel", "mncad"));
    expect(r.ng).toContain(`DENY fetch ${DEF_HOST}`); // pokus o skutečný příjem (v testu zastaví netguard)
    expect(r.status).not.toMatch(/vývojová kopie/);
  }, 300_000);
});

describe("N19-01b netguard: proxy tunel (HTTP CONNECT) jen na loopback", () => {
  it("CONNECT přes loopback proxy na cizí cíl se odmítne a zapíše; na loopback cíl projde; fetch přes proxy taky ne", async () => {
    const lines: string[] = [];
    const proxy = http.createServer();
    proxy.on("connect", (r, sock) => {
      lines.push(String(r.url));
      sock.end("HTTP/1.1 200 Connection Established\r\n\r\n");
    });
    await new Promise<void>((r) => proxy.listen(0, "127.0.0.1", r));
    const port = (proxy.address() as { port: number }).port;
    const log = path.join(tmp, "ng-connect.log");
    const code = `
      import http from "node:http"; import net from "node:net";
      const once = (path) => new Promise((res) => {
        const q = http.request({ host: "127.0.0.1", port: ${port}, method: "CONNECT", path });
        q.on("connect", () => res("ok")); q.on("error", (e) => res("err:" + e.message)); q.end();
      });
      const raw = () => new Promise((res) => { const s = net.connect(${port}, "127.0.0.1", () => { s.write("CONNECT 203.0.113.7:443 HTTP/1.1\\r\\nHost: 203.0.113.7:443\\r\\n\\r\\n"); });
        s.on("error", (e) => res("err:" + e.message)); s.on("close", () => res("closed")); s.on("data", () => res("data")); });
      const f = await fetch("https://${DEF_HOST}/rest/v1/").then(() => "ok", (e) => "err:" + e.message);
      console.log(JSON.stringify({ a: await once("${DEF_HOST}:443"), b: await once("[::1]:443"), c: await once("127.0.0.1:${port}"), d: await raw(), f }));
    `;
    const out = await new Promise<string>((resolve) => {
      const c = spawn(process.execPath, ["--input-type=module", "-e", code], { env: childEnv(log, { HTTPS_PROXY: `http://127.0.0.1:${port}`, NODE_USE_ENV_PROXY: "1" }) });
      let s = "";
      c.stdout.on("data", (d) => (s += d));
      c.stderr.on("data", (d) => (s += d));
      c.on("close", () => resolve(s));
    });
    await new Promise<void>((r) => proxy.close(() => r()));
    const res = JSON.parse(out.trim().split("\n").pop() ?? "{}") as Record<string, string>;
    expect(res.a).toMatch(/^err:netguard/);
    expect(res.b).toBe("ok");
    expect(res.c).toBe("ok");
    expect(res.d).not.toBe("data");
    expect(res.f).toMatch(/netguard/);
    expect(lines).not.toContain(`${DEF_HOST}:443`);
    expect(lines).not.toContain("203.0.113.7:443");
    expect(lines).toEqual(expect.arrayContaining(["[::1]:443", `127.0.0.1:${port}`]));
    const ng = fs.readFileSync(log, "utf8");
    expect(ng).toContain(`DENY connect ${DEF_HOST}`);
    expect(ng).toContain("DENY connect 203.0.113.7");
  }, 60_000);
});
