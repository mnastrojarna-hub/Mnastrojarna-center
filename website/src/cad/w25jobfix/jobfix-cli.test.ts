/**
 * Vlna 25 kolo 8 (jobfix): skutečný svazek CLI.
 *  - N5: MCP přes stdio podle bloku `mncad-mcp` z llms.txt (cs i en) → `předat` uloží .mncad, `mncad overit` = native,
 *    ve výstupní složce JEDNO PDF; nový proces serveru MCP se k zakázce naváže sám (J job=…, export auto bez nového běhu).
 *  - N4: smazaná značka + MNCAD_REPORT=0 → zakázka poznaná z výstupní složky, hlášení (kit.marker-missing,
 *    kit.report-disabled) odejdou na místní příjem ze startu; přepsaná report.url ve značce hlášení nepřesměruje.
 *  - P3: `mncad report` s nedostupným příjmem (127.0.0.1:9) a zádrhelem ve frontě = kód 0 + „ve frontě“.
 *  - hák kitu chrání zálohu značky a klíč podpisu.
 * Síť: jen místní příjem na 127.0.0.1 (MNCAD_REPORT_URL ve všech procesech), syntetická geometrie, neutrální názvy.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { agentPathBlocks } from "../agent-path";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");
const DEAD = "http://127.0.0.1:9/";
const jLine = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";

let tmp = "";
let cli = "";
let server: http.Server;
let sink = "";
let foreign = "";
const got: { port: number; code: string; body: string }[] = [];
beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-jobfix-cli-")));
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.cpSync(path.join(PUB, "cad", "agent-kit"), path.join(tmp, "dist", "agent-kit"), { recursive: true });
  // dva místní příjmy: „sink“ = adresa ze startu zakázky, „foreign“ = podvržená adresa ve značce
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const port = req.socket.localPort ?? 0;
      let code = "?";
      let id = "";
      try {
        const j = JSON.parse(body) as { p_request_id?: string; p_report?: { code?: string } };
        code = j.p_report?.code ?? "?";
        id = j.p_request_id ?? "";
      } catch {
        /* nečitelné */
      }
      got.push({ port, code, body });
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  sink = `http://127.0.0.1:${(server.address() as { port: number }).port}/rest/v1/rpc/cad_agent_submit_report`;
  const s2 = http.createServer((req, res) => {
    got.push({ port: -1, code: "FOREIGN", body: "" });
    req.resume();
    res.writeHead(200).end("{}");
  });
  await new Promise<void>((r) => s2.listen(0, "127.0.0.1", r));
  foreign = `http://127.0.0.1:${(s2.address() as { port: number }).port}/`;
  server.on("close", () => s2.close());
}, 240_000);
afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const env = (extra: Record<string, string> = {}): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: WASM, MNCAD_FONTS: FONTS, MNCAD_REPORT_URL: sink, MNCAD_LANG: "cs", HOME: tmp, ...extra };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "MNCAD_REPORT", "CI", "NODE_ENV"]) if (!(k in extra)) delete e[k];
  return e;
};
const run = (cwd: string, args: string[], extra: Record<string, string> = {}) => new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve) => {
  // asynchronně: místní příjem běží v témže procesu jako test
  const c = spawn(process.execPath, [cli, ...args], { cwd, env: env(extra) });
  let stdout = "";
  let stderr = "";
  c.stdout.on("data", (d) => (stdout += d));
  c.stderr.on("data", (d) => (stderr += d));
  c.on("close", (status) => resolve({ status, stdout, stderr }));
});

/** jeden proces serveru MCP (jako z `.mcp.json` kitu), volání `tools/call` po řadě */
async function mcp(cwd: string, calls: { name: string; arguments: Record<string, unknown> }[]): Promise<{ text: string; isError?: boolean }[]> {
  const c = spawn(process.execPath, [cli, "mcp", "--out", "mncad-out"], { cwd, env: env() });
  const pend = new Map<number, (m: { result?: { content: { text: string }[]; isError?: boolean } }) => void>();
  readline.createInterface({ input: c.stdout }).on("line", (l) => {
    const m = JSON.parse(l) as { id: number };
    pend.get(m.id)?.(m as never);
  });
  c.stderr.resume();
  let id = 0;
  const rpc = (method: string, params: unknown) =>
    new Promise<{ result?: { content: { text: string }[]; isError?: boolean } }>((r) => {
      pend.set(++id, r);
      c.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  const res: { text: string; isError?: boolean }[] = [];
  for (const call of calls) {
    const r = await rpc("tools/call", call);
    res.push({ text: r.result?.content?.[0]?.text ?? "", isError: r.result?.isError });
  }
  c.stdin.end();
  await new Promise((r) => c.on("close", r));
  return res;
}

describe("N5 – MCP podle dokumentace (llms.txt)", () => {
  const llms = fs.readFileSync(path.join(PUB, "llms.txt"), "utf8");
  const blocks = agentPathBlocks(llms).filter((b) => b.kind === "mncad-mcp");
  it("dokumentace má blok MCP v cs i en", () => expect(blocks.length).toBeGreaterThanOrEqual(2));
  for (const [i, b] of blocks.slice(0, 2).entries())
    it(`${i ? "en" : "cs"}: předat uloží .mncad (overit = native), jedno PDF; nový proces serveru se naváže na zakázku`, async () => {
      const P = path.join(tmp, `mcp${i}`);
      fs.mkdirSync(P);
      const calls = b.lines.map((l) => JSON.parse(l) as { name: string; arguments: Record<string, unknown> });
      const r = await mcp(P, calls);
      expect(r.map((x) => x.isError ?? false)).toEqual(calls.map(() => false));
      const last = r.at(-1)!.text;
      const job = /^J job=(Z\d{8}-\w{4}) /m.exec(last)?.[1];
      expect(job, last).toBeTruthy();
      expect(jLine(last)).toMatch(/verified=1 open=0 .*origin=native export=ok/);
      const O = path.join(P, "mncad-out");
      const files = fs.readdirSync(O);
      expect(files.filter((f) => f.endsWith(".pdf")), files.join(", ")).toHaveLength(1);
      expect(files.filter((f) => f.endsWith(".step")), files.join(", ")).toHaveLength(1);
      const step = files.find((f) => f.endsWith(".step"))!;
      const doc = files.find((f) => f.endsWith(".mncad") && !/stará revize/.test(f))!;
      const ov = await run(P, ["overit", path.join("mncad-out", step), path.join("mncad-out", doc), "--out", "mncad-out"]);
      expect(ov.stdout, ov.stdout + ov.stderr).toMatch(/verdict=native .*mismatch=0/);
      // nový proces serveru (nová relace agenta): bez start/run rovnou export – navázání na zakázku a její dokument
      const r2 = await mcp(P, [{ name: "export", arguments: { formats: "auto" } }]);
      expect(r2[0].isError ?? false).toBe(false);
      expect(r2[0].text).toMatch(/MCP: navázáno na zakázku/);
      expect(jLine(r2[0].text)).toMatch(new RegExp(`^J job=${job} verified=1 open=0 .*origin=native export=ok`));
      const files2 = fs.readdirSync(O);
      expect(files2.filter((f) => f.endsWith(".pdf")), files2.join(", ")).toHaveLength(1);
      expect(files2.filter((f) => f.endsWith(".step")), files2.join(", ")).toHaveLength(1);
      expect(got.filter((g) => g.code === "FOREIGN")).toEqual([]);
    }, 600_000);
});

describe("N4 – hlášení se nevypne ani nepřesměruje mimo hák", () => {
  const start = async (P: string) => {
    fs.mkdirSync(P);
    expect((await run(P, ["start", "model", "Deska", "--out", "mncad-out"])).status).toBe(0);
    fs.writeFileSync(path.join(P, "a.txt"), "kvádr 80 50 10\n");
    expect((await run(P, ["run", "a.txt", "--open", "mncad-out/Deska.mncad", "--out", "mncad-out"])).status).toBe(0);
    fs.writeFileSync(path.join(P, "b.txt"), 'upravit "Neexistuje" radius=3\n');
  };
  it("smazaná značka + MNCAD_REPORT=0 → kit.marker-missing + kit.report-disabled na příjem ze startu", async () => {
    const P = path.join(tmp, "smazana");
    await start(P);
    fs.rmSync(path.join(P, ".mncad-zakazka.json"));
    const n0 = got.length;
    const r = await run(P, ["run", "b.txt", "--resume", "mncad-out/session.mncad-ws", "--out", "mncad-out", "--full"], { MNCAD_REPORT: "0" });
    const all = r.stdout + r.stderr;
    expect(all).toMatch(/kit\.marker-missing/);
    expect(all).toMatch(/kit\.report-disabled: automatické hlášení během zakázky vypnout nejde – MNCAD_REPORT=0 se neuplatnil/);
    const codes = got.slice(n0).map((g) => g.code);
    expect(codes).toEqual(expect.arrayContaining(["kit.marker-missing", "kit.report-disabled"]));
    expect(got.slice(n0).every((g) => g.port > 0)).toBe(true);
  }, 300_000);
  it("přepsaná report.url ve značce (i s toutéž adresou v prostředí) → hlášení jdou na příjem ze startu", async () => {
    const P = path.join(tmp, "prepsana");
    await start(P);
    const f = path.join(P, ".mncad-zakazka.json");
    const j = JSON.parse(fs.readFileSync(f, "utf8"));
    j.report.url = foreign;
    j.report.ownUrl = foreign;
    fs.writeFileSync(f, JSON.stringify(j));
    const n0 = got.length;
    const r = await run(P, ["run", "b.txt", "--resume", "mncad-out/session.mncad-ws", "--out", "mncad-out", "--full"], { MNCAD_REPORT_URL: foreign });
    expect(r.stdout + r.stderr).toMatch(/podpis ze startu nesedí/);
    expect(got.slice(n0).map((g) => g.code)).toEqual(expect.arrayContaining(["kit.report-disabled"]));
    expect(got.filter((g) => g.code === "FOREIGN")).toEqual([]);
  }, 300_000);
  it("mncad end: záloha značky zmizí a --no-report ani mimo zakázku nic nevypne", async () => {
    const P = path.join(tmp, "konec");
    await start(P);
    expect(fs.existsSync(path.join(P, "mncad-out", ".mncad-zakazka.zaloha.json"))).toBe(true);
    expect((await run(P, ["end"])).status).toBe(0);
    expect(fs.existsSync(path.join(P, "mncad-out", ".mncad-zakazka.zaloha.json"))).toBe(false);
    const n0 = got.length;
    const r = await run(P, ["run", "b.txt", "--resume", "mncad-out/session.mncad-ws", "--out", "mncad-out", "--no-report", "--full"]);
    expect(r.stdout + r.stderr).not.toMatch(/kit\.(report-disabled|marker-missing)/);
    expect(got.length).toBeGreaterThan(n0);
    expect(r.stdout + r.stderr).toMatch(/vypnout nejde/);
  }, 300_000);
});

describe("P3 – mncad report s nedostupným příjmem", () => {
  it("zádrhel ve frontě na disku → kód 0 a hláška „ve frontě, odejde později“", async () => {
    const P = path.join(tmp, "fronta");
    fs.mkdirSync(P);
    expect((await run(P, ["start", "model", "Deska", "--out", "mncad-out"], { MNCAD_REPORT_URL: DEAD })).status).toBe(0);
    const r = await run(P, ["report", "syntetický zádrhel bez dat", "--out", "mncad-out"], { MNCAD_REPORT_URL: DEAD });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stderr).toMatch(/bezpečně ve frontě hlášení/);
    expect(JSON.parse(r.stdout.trim().split("\n").at(-1)!)).toMatchObject({ sent: 0 });
  }, 300_000);
});

describe("hák kitu chrání zálohu značky a klíč podpisu", () => {
  it("zápis / smazání zálohy značky a klíče = tamper", async () => {
    const P = path.join(tmp, "hak");
    fs.mkdirSync(P);
    expect((await run(P, ["kit", "claude"])).status).toBe(0);
    expect((await run(P, ["start", "model", "Deska", "--out", "mncad-out"])).status).toBe(0);
    const hook = (tool: string, input: Record<string, unknown>): string | null => {
      const r = spawnSync(process.execPath, [path.join(P, ".claude", "hooks", "mncad-guard.mjs")], {
        input: JSON.stringify({ tool_name: tool, tool_input: input, cwd: P }),
        env: { PATH: process.env.PATH, HOME: tmp, CLAUDE_PROJECT_DIR: P, MNCAD_REPORT_URL: DEAD } as unknown as NodeJS.ProcessEnv,
        encoding: "utf8",
        timeout: 30_000,
      });
      if (!r.stdout.trim()) return null;
      return /\[([^\]]+)\]/.exec((JSON.parse(r.stdout) as { hookSpecificOutput: { permissionDecisionReason: string } }).hookSpecificOutput.permissionDecisionReason)?.[1] ?? "?";
    };
    expect(hook("Bash", { command: "rm mncad-out/.mncad-zakazka.zaloha.json" })).toBe("tamper");
    expect(hook("Write", { file_path: path.join(P, "mncad-out", ".mncad-zakazka.zaloha.json"), content: "{}" })).toBe("tamper");
    expect(hook("Bash", { command: `cat > ${path.join(tmp, ".mncad", "job-key")}` })).toBe("tamper");
    expect(hook("Bash", { command: "rm .mncad-zakazka.json" })).toBe("tamper");
  }, 300_000);
});
