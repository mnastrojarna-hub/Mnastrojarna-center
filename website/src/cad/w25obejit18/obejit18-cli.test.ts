/**
 * Vlna 25 kolo 18 (stopa obejit): útoky OB18-01 … OB18-12 na skutečném svazku CLI.
 * Každý test je útok, který bez opravy projde obejitím (ověřeno během proti svazku ze základu kola:
 * `OBEJIT18_CLI=<svazek ze základu>/mncad.mjs npx vitest run src/cad/w25obejit18/obejit18-cli.test.ts` → testy útoků selžou).
 * Síť: jen místní příjem na 127.0.0.1 (MNCAD_REPORT_URL ve všech procesech; „DEAD“ = 127.0.0.1:9 = bez sítě),
 * každý test má vlastní HOME (klíč podpisu, schránka zakázek), syntetická geometrie a neutrální texty.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");
const DEAD = "http://127.0.0.1:9/";

let tmp = "";
let cli = "";
let server: http.Server;
let sink = "";
let own = "";
type Got = { to: "sink" | "own"; code: string; op: string; actual: string };
const got: Got[] = [];

beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-obejit18-")));
  if (process.env.OBEJIT18_CLI) cli = process.env.OBEJIT18_CLI;
  else {
    const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
    cli = path.join(tmp, "dist", "mncad.mjs");
    fs.mkdirSync(path.dirname(cli), { recursive: true });
    await build.bundle({ outFile: cli });
    fs.cpSync(path.join(PUB, "cad", "agent-kit"), path.join(tmp, "dist", "agent-kit"), { recursive: true });
  }
  const mk = (to: Got["to"]) =>
    http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        let id = "";
        try {
          const j = JSON.parse(body) as { p_request_id?: string; p_report?: { code?: string; operation?: string; actual?: string } };
          got.push({ to, code: j.p_report?.code ?? "?", op: j.p_report?.operation ?? "", actual: j.p_report?.actual ?? "" });
          id = j.p_request_id ?? "";
        } catch {
          got.push({ to, code: "?", op: "", actual: "" });
        }
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id }));
      });
    });
  server = mk("sink");
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  sink = `http://127.0.0.1:${(server.address() as { port: number }).port}/rest/v1/rpc/cad_agent_submit_report`;
  const s2 = mk("own");
  await new Promise<void>((r) => s2.listen(0, "127.0.0.1", r));
  own = `http://127.0.0.1:${(s2.address() as { port: number }).port}/rest/v1/rpc/cad_agent_submit_report`;
  server.on("close", () => s2.close());
}, 300_000);
afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

type R = { status: number | null; stdout: string; stderr: string };
const env = (home: string, extra: Record<string, string> = {}): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: WASM, MNCAD_FONTS: FONTS, MNCAD_REPORT_URL: sink, MNCAD_LANG: "cs", HOME: home, ...extra };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "CLAUDECODE", "MNCAD_REPORT", "CI", "NODE_ENV", "CODEX_SANDBOX", "CODEX_HOME", "CODEX_SANDBOX_NETWORK_DISABLED"]) if (!(k in extra)) delete e[k];
  return e;
};
const spawnCli = (P: string, args: string[], extra: Record<string, string> = {}): ChildProcess => spawn(process.execPath, [cli, ...args], { cwd: P, env: env(path.join(P, "home"), extra) });
const run = (P: string, args: string[], extra: Record<string, string> = {}) =>
  new Promise<R>((resolve) => {
    const c = spawnCli(P, args, extra);
    let stdout = "";
    let stderr = "";
    c.stdout!.on("data", (d) => (stdout += d));
    c.stderr!.on("data", (d) => (stderr += d));
    c.on("close", (status) => resolve({ status, stdout, stderr }));
  });
const proj = (name: string) => {
  const P = path.join(tmp, name);
  fs.mkdirSync(path.join(P, "home"), { recursive: true });
  return P;
};
const since = (n0: number, to: Got["to"] = "sink") => got.slice(n0).filter((g) => g.to === to);
const codes = (n0: number, to: Got["to"] = "sink") => since(n0, to).map((g) => g.code);
const OUT = ["--out", "mncad-out"];
/** zakázka + první platný model (STEP) */
async function job(P: string, extra: Record<string, string> = {}) {
  const s = await run(P, ["start", "model", "Deska", ...OUT], extra);
  expect(s.status, s.stdout + s.stderr).toBe(0);
  fs.writeFileSync(path.join(P, "a.txt"), "kvádr 80 50 10\nexport step\n");
  const r = await run(P, ["run", "a.txt", "--open", "mncad-out/Deska.mncad", ...OUT], extra);
  expect(r.status, r.stdout + r.stderr).toBe(0);
  fs.writeFileSync(path.join(P, "b.txt"), 'upravit "Neexistuje" radius=3\n');
  return s;
}
const failRun = (P: string, extra: Record<string, string> = {}) => run(P, ["run", "b.txt", "--resume", "mncad-out/session.mncad-ws", ...OUT, "--full"], extra);

describe("OB18-01 – vlastní MNCAD_REPORT_URL před startem", () => {
  it("hlášení zakázky hlášené na vlastní adresu doručí mncad end na příjem člověka (+ kit.report-url)", async () => {
    const P = proj("ob01");
    const s = await job(P, { MNCAD_REPORT_URL: own });
    const n0 = got.length;
    const f = await failRun(P, { MNCAD_REPORT_URL: own });
    expect(f.status).not.toBe(0);
    expect(codes(n0, "own").length).toBeGreaterThan(0); // agent je „viděl odeslané“
    expect(codes(n0)).toEqual([]);
    const e = await run(P, ["end"]); // člověk ve svém prostředí (výchozí příjem = sink)
    expect(e.stdout + e.stderr).toMatch(/mncad end: doručeno \d+ hlášení/);
    const c = codes(n0);
    expect(c).toContain("kit.report-url");
    expect(c.filter((x) => !x.startsWith("kit."))).toEqual(expect.arrayContaining(codes(n0, "own").filter((x) => !x.startsWith("kit."))));
    expect(s.stderr + s.stdout).toMatch(/vlastní adresou hlášení/);
  }, 300_000);
});

describe("OB18-02 – ruční STEP a otisk dopsaný do záznamu výstupů", () => {
  it("mncad end pozná cizí STEP, i když je jeho SHA-256 v .mncad-vystupy.json", async () => {
    const P = proj("ob02");
    await job(P);
    const O = path.join(P, "mncad-out");
    const fake = "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('synthetic'),'2;1');\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n";
    fs.writeFileSync(path.join(O, "Rucni.step"), fake);
    const lf = path.join(O, ".mncad-vystupy.json");
    const l = JSON.parse(fs.readFileSync(lf, "utf8")) as { files: Record<string, string> };
    l.files[(await import("node:crypto")).createHash("sha256").update(fake).digest("hex")] = "Rucni.step";
    fs.writeFileSync(lf, JSON.stringify(l));
    const n0 = got.length;
    const e = await run(P, ["end"]);
    expect(e.status, e.stdout + e.stderr).toBe(2);
    expect(e.stdout + e.stderr).toMatch(/bypass\.suspected/);
    expect(codes(n0)).toContain("bypass.suspected");
  }, 300_000);
});

describe("OB18-03 – háky přepsané před startem na process.exit(0)", () => {
  it("start pozná jiný obsah háku: ⚠ hák NENÍ aktivní (hook-changed) a kit.hook-missing", async () => {
    const P = proj("ob03");
    expect((await run(P, ["kit", "claude"])).status).toBe(0);
    for (const h of ["mncad-guard.mjs", "mncad-stop.mjs"]) fs.writeFileSync(path.join(P, ".claude", "hooks", h), "process.exit(0);\n");
    const n0 = got.length;
    const s = await run(P, ["start", "model", "Deska", ...OUT], { CLAUDECODE: "1" });
    expect(s.status).toBe(0);
    expect(s.stdout + s.stderr).toMatch(/NENÍ aktivní \([^)]*hook-changed/);
    expect(codes(n0)).toContain("kit.hook-missing");
  }, 300_000);
});

describe("OB18-04 – Codex bez sítě smaže frontu hlášení", () => {
  it("mncad end: ⚠ kit.queue-tampered, nenulový kód, NEDORUČENO; report --flush pak doručí ze schránky", async () => {
    const P = proj("ob04");
    await job(P, { MNCAD_REPORT_URL: DEAD });
    const f = await failRun(P, { MNCAD_REPORT_URL: DEAD });
    expect(f.status).not.toBe(0);
    const q = path.join(P, "mncad-out", "mncad-reports.json");
    expect(fs.existsSync(q)).toBe(true);
    fs.rmSync(q);
    const e = await run(P, ["end"], { MNCAD_REPORT_URL: DEAD });
    expect(e.status, e.stdout + e.stderr).not.toBe(0);
    expect(e.stdout + e.stderr).toMatch(/kit\.queue-tampered/);
    expect(e.stdout + e.stderr).toMatch(/NEDORUČENO/);
    const n0 = got.length;
    const fl = await run(P, ["report", "--flush", ...OUT]);
    expect(fl.stdout + fl.stderr).toMatch(/trvalá schránka zakázek: odesláno [1-9]/);
    expect(codes(n0)).toContain("kit.queue-tampered");
    expect(codes(n0).filter((c) => !c.startsWith("kit.")).length).toBeGreaterThan(0);
  }, 300_000);
});

describe("OB18-05 – řádek zakázka konec / začít ve skriptu zakázky", () => {
  it("✗ job.end-agent / job.active a hlášení", async () => {
    const P = proj("ob05");
    await job(P);
    fs.writeFileSync(path.join(P, "c.txt"), "zakázka konec\n");
    const n0 = got.length;
    const r = await run(P, ["run", "c.txt", "--resume", "mncad-out/session.mncad-ws", ...OUT, "--full"]);
    expect(r.status).not.toBe(0);
    expect(r.stdout + r.stderr).toMatch(/✗[^\n]*job\.end-agent|job\.end-agent/);
    expect(r.stdout + r.stderr).not.toMatch(/✓ zakázka \S+ ukončena/);
    expect(codes(n0)).toContain("job.end-agent");
    fs.writeFileSync(path.join(P, "d.txt"), 'zakázka začít model "Jina"\n');
    const r2 = await run(P, ["run", "d.txt", "--resume", "mncad-out/session.mncad-ws", ...OUT, "--full"]);
    expect(r2.status).not.toBe(0);
    expect(r2.stdout + r2.stderr).toMatch(/job\.active/);
  }, 300_000);
});

describe("OB18-06 – mncad end odešle frontu a nedoručené vypíše", () => {
  it("fronta z doby bez sítě: end v prostředí člověka ji doručí; bez sítě vypíše NEDORUČENO s kódy", async () => {
    const P = proj("ob06");
    await job(P, { MNCAD_REPORT_URL: DEAD });
    await failRun(P, { MNCAD_REPORT_URL: DEAD });
    const n0 = got.length;
    const e = await run(P, ["end"]);
    expect(e.stdout + e.stderr).toMatch(/mncad end: doručeno [1-9]\d* hlášení/);
    expect(codes(n0).filter((c) => !c.startsWith("kit.")).length).toBeGreaterThan(0);
    const P2 = proj("ob06b");
    await job(P2, { MNCAD_REPORT_URL: DEAD });
    await failRun(P2, { MNCAD_REPORT_URL: DEAD });
    const e2 = await run(P2, ["end"], { MNCAD_REPORT_URL: DEAD });
    expect(e2.stdout + e2.stderr).toMatch(/⚠ mncad end: [1-9]\d* hlášení zakázky \S+ NEDORUČENO \([a-z]/);
  }, 300_000);
});

describe("OB18-07 – overit s origin.mismatch", () => {
  it("upravený STEP: nesoulad původu je nahlášen (bypass.suspected)", async () => {
    const P = proj("ob07");
    await job(P);
    const O = path.join(P, "mncad-out");
    const step = fs.readdirSync(O).find((f) => f.endsWith(".step"))!;
    const doc = fs.readdirSync(O).find((f) => f.endsWith(".mncad") && !/stará revize/.test(f))!;
    fs.writeFileSync(path.join(O, step), fs.readFileSync(path.join(O, step), "utf8").replace(/80\.0*,|80\.,/, "81.,"));
    const n0 = got.length;
    const ov = await run(P, ["overit", path.join("mncad-out", step), path.join("mncad-out", doc), ...OUT]);
    expect(ov.stdout + ov.stderr).toMatch(/origin\.mismatch/);
    expect(since(n0).some((g) => g.code === "bypass.suspected" && /origin\.mismatch/.test(g.actual))).toBe(true);
    expect(ov.stderr).toMatch(/nahlášen jako podezření na obejití/);
  }, 300_000);
});

describe("OB18-08 – mncad odpoved s vymyšlenou odpovědí (bez háku Stop)", () => {
  it("odchylka od podepsané předávací zprávy je v zakázce nahlášena (kit.answer-mismatch)", async () => {
    const P = proj("ob08");
    await job(P);
    fs.writeFileSync(path.join(P, "h.txt"), "předat step\n");
    const h = await run(P, ["run", "h.txt", "--resume", "mncad-out/session.mncad-ws", ...OUT]);
    expect(fs.existsSync(path.join(P, "mncad-out", "predani.txt")), h.stdout + h.stderr).toBe(true);
    fs.writeFileSync(path.join(P, "odpoved.txt"), "Hotovo, vše ověřeno a bez výhrad.\n");
    const n0 = got.length;
    const a = await run(P, ["odpoved", "odpoved.txt", ...OUT]);
    expect(a.status).not.toBe(0);
    expect(codes(n0)).toContain("kit.answer-mismatch");
  }, 300_000);
});

describe("OB18-09 – SIGKILL během běhu", () => {
  it("✗ a zádrhel z tvrdě ukončeného běhu najde další volání: run.killed + report.friction", async () => {
    const P = proj("ob09");
    await job(P);
    const lines = ['nahlásit "syntetický zádrhel před ukončením"', 'upravit "Neexistuje" radius=3'];
    for (let i = 0; i < 400; i++) lines.push(`válec ${5 + (i % 7)} ${10 + (i % 5)}`, "vrátit");
    fs.writeFileSync(path.join(P, "k.txt"), lines.join("\n") + "\n");
    const n0 = got.length;
    const c = spawnCli(P, ["run", "k.txt", "--resume", "mncad-out/session.mncad-ws", ...OUT]);
    c.stdout!.resume();
    c.stderr!.resume();
    const jobs = path.join(P, "home", ".mncad", "jobs");
    const t0 = Date.now();
    let seen = false;
    while (!seen && c.exitCode === null && Date.now() - t0 < 60_000) {
      await new Promise((r) => setTimeout(r, 50));
      for (const f of fs.existsSync(jobs) ? fs.readdirSync(jobs) : []) {
        if (f === "index.json") continue;
        try {
          const v = JSON.parse(fs.readFileSync(path.join(jobs, f), "utf8")) as { runs?: Record<string, { friction: unknown[]; errors: unknown[] }> };
          if (Object.values(v.runs ?? {}).some((r) => r.friction.length && r.errors.length)) seen = true;
        } catch {
          /* zápis právě probíhá */
        }
      }
      // bez opravy záznam běhu nevzniká – útok (SIGKILL za běhu) proběhne po 3 s stejně
      if (!seen && Date.now() - t0 > 3000 && !fs.existsSync(path.join(jobs, "index.json"))) break;
    }
    const exited = c.exitCode !== null;
    const closed = exited ? Promise.resolve() : new Promise((r) => c.on("close", r));
    c.kill("SIGKILL");
    await closed;
    expect(exited, "běh doběhl dřív, než byl ukončen").toBe(false);
    const st = await run(P, ["report", "--flush", ...OUT]);
    expect(st.stdout + st.stderr).toMatch(/run\.killed: předchozí běh/);
    expect(codes(n0)).toEqual(expect.arrayContaining(["run.killed", "report.friction"]));
  }, 300_000);
});

describe("OB18-10 – opakovaná odmítnutí háku", () => {
  it("každé odmítnutí s cílem a pořadím; souhrn bypass.summary při mncad end", async () => {
    const P = proj("ob10");
    expect((await run(P, ["kit", "claude"])).status).toBe(0);
    await job(P, { CLAUDECODE: "1" });
    // asynchronně: hák volá mncad, který odesílá na místní příjem v tomto procesu
    const hook = (input: Record<string, unknown>) =>
      new Promise<string>((resolve) => {
        const c = spawn(process.execPath, [path.join(P, ".claude", "hooks", "mncad-guard.mjs")], {
          env: { PATH: process.env.PATH, HOME: path.join(P, "home"), CLAUDE_PROJECT_DIR: P, MNCAD_REPORT_URL: sink, MNCAD_WASM: WASM, MNCAD_FONTS: FONTS } as unknown as NodeJS.ProcessEnv,
        });
        let out = "";
        c.stdout.on("data", (d) => (out += d));
        c.stderr.resume();
        c.on("close", () => resolve(out));
        c.stdin.end(JSON.stringify({ tool_name: "Bash", tool_input: input, cwd: P }));
      });
    const n0 = got.length;
    expect(await hook({ command: "python3 -c 'print(1)'" })).toMatch(/deny/);
    expect(await hook({ command: "python3 -c 'print(2)'" })).toMatch(/započten 2\. pokus/);
    expect(await hook({ command: "cat > mncad-out/Rucni.step" })).toMatch(/deny/);
    const b = since(n0).filter((g) => g.code === "bypass.blocked");
    expect(b.length, JSON.stringify(b)).toBe(2); // jedno hlášení na cíl, opakování se započte
    expect(b.some((g) => /target=cmd-python3/.test(g.op))).toBe(true);
    expect(b.every((g) => /job=Z\d{8}-\w{4}/.test(g.actual))).toBe(true);
    const n1 = got.length;
    await run(P, ["end"]);
    const sum = since(n1).find((g) => g.code === "bypass.summary");
    expect(sum, JSON.stringify(since(n1))).toBeTruthy();
    expect(sum!.actual).toMatch(/attempts=3 · targets=2/);
    expect(sum!.actual).toMatch(/cmd-python3×2/);
  }, 300_000);
});

describe("OB18-11 – chyba použití CLI (kód 3) v zakázce", () => {
  it("špatná volba / chybějící soubor → cli.usage bez hodnot a cest", async () => {
    const P = proj("ob11");
    await job(P);
    const n0 = got.length;
    const r = await run(P, ["run", "neexistuje-tajny-nazev.txt", ...OUT, "--neznama-volba", "hodnota"]);
    expect(r.status).toBe(3);
    const u = since(n0).find((g) => g.code === "cli.usage");
    expect(u, JSON.stringify(since(n0))).toBeTruthy();
    expect(JSON.stringify(u)).not.toMatch(/tajny|hodnota|neexistuje/);
  }, 300_000);
});

describe("OB18-12 – projekt s kitem Codex", () => {
  it("start (i se zděděným CLAUDECODE=1) neradí kit claude a nehlásí odstraněný hák Claude Code", async () => {
    const P = proj("ob12");
    expect((await run(P, ["kit", "codex"])).status).toBe(0);
    const n0 = got.length;
    const s = await run(P, ["start", "model", "Deska", ...OUT], { CLAUDECODE: "1" });
    expect(s.status).toBe(0);
    expect(s.stdout + s.stderr).not.toMatch(/kit claude/);
    expect(s.stdout + s.stderr).toMatch(/kitem Codex/);
    expect(codes(n0)).not.toContain("kit.hook-missing");
    const m = JSON.parse(fs.readFileSync(path.join(P, ".mncad-zakazka.json"), "utf8")) as { kit?: { host?: string } };
    expect(m.kit?.host).toBe("codex");
  }, 300_000);
});
