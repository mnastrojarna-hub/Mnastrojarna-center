/**
 * Vlna 25 kolo 3 (bod 5): veřejná dokumentace vede agenta PŘESNĚ cestou, která dá NATIVNÍ + verified=1 + předat HOTOVO.
 * Test čte VYGENEROVANÉ veřejné soubory (llms.txt, rezim-pro-agenty*.md, schema-pro-ai.md = návod, tahák) a instrukce
 * MCP serveru (`initialize` skutečného svazku), vytáhne z nich ukázku cesty (cad/agent-path.ts) a PROVEDE ji:
 *  - blok `mncad` (konzole / window.mncad.run) v cs / en / de přes engine runReport;
 *  - bloky `mncad-file` + `mncad-cli` z llms.txt přes skutečný svazek CLI (`mncad start` → `run --open` → `run --resume`,
 *    pak `mncad overit`);
 *  - blok `mncad-mcp` z instrukcí MCP serveru přes `mncad mcp` (JSON-RPC po řádcích).
 * Hlášení vypnutá, žádná síť; syntetická geometrie, neutrální názvy.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatRun, runReport } from "../engine/run-protocol";
import { clearProofs, stepOriginOf } from "../provenance";
import { agentPathBlocks, agentPathSection, type PathBlock, type PathLang } from "../agent-path";
import { AGENT_GUIDE } from "../agent-guide";
import { AGENT_CHEATSHEET } from "../agent-cheatsheet";
import { mcpInstructions } from "../cli/mcp";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");
const read = (rel: string) => fs.readFileSync(path.join(PUB, rel), "utf8");
const RULES: Record<PathLang, string> = { cs: "cad/rezim-pro-agenty.md", en: "cad/rezim-pro-agenty.en.md", de: "cad/rezim-pro-agenty.de.md" };
const TAHAK: Record<PathLang, string> = { cs: "cad/tahak.md", en: "cad/tahak.en.md", de: "cad/tahak.de.md" };
const LANGS: PathLang[] = ["cs", "en", "de"];

const jLine = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";
const handover = (out: string) => /^= L\d+ value "[^"]*" state=(\S+) .* origin=(\S+)$/m.exec(out);
const one = (blocks: PathBlock[], kind: PathBlock["kind"]) => {
  const b = blocks.filter((x) => x.kind === kind);
  expect(b.length, kind).toBeGreaterThan(0);
  return b;
};
/** jednoduché dělení řádku shellu (slova a "uvozovky") */
const words = (line: string) => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);

describe("dokumentace obsahuje tutéž cestu (jeden zdroj cad/agent-path.ts)", () => {
  it("llms.txt, rezim-pro-agenty*, návod (zdroj i schema-pro-ai.md), instrukce MCP, tahák", () => {
    const llms = read("llms.txt");
    expect(llms).toContain(agentPathSection("cs"));
    expect(llms).toContain(agentPathSection("en"));
    const guideSection = agentPathSection("cs").replace(/^## /, "### ");
    expect(AGENT_GUIDE).toContain(guideSection);
    expect(read("cad/schema-pro-ai.md")).toContain(guideSection);
    for (const l of LANGS) {
      const rules = read(RULES[l]);
      expect(rules, l).toContain(agentPathSection(l));
      // otisk pravidel zůstává posledním řádkem
      expect(rules.trimEnd().split("\n").pop(), l).toMatch(/^MNCAD-RULES [0-9a-f]{8}$/);
      expect(mcpInstructions(l), l).toContain(agentPathSection(l));
      // tahák: tytéž příkazy CLI jako blok `mncad-cli` (se zkráceným názvem složky výstupu)
      const t = read(TAHAK[l]);
      expect(t).toBe(AGENT_CHEATSHEET[l]);
      expect(Buffer.byteLength(t)).toBeLessThanOrEqual(5120);
      const cli = one(agentPathBlocks(agentPathSection(l)), "mncad-cli")[0].lines;
      for (const c of cli) expect(t, c).toContain(c.replace(/mncad-out/g, "o"));
    }
  });
});

describe("konzole / window.mncad.run: blok `mncad` z rezim-pro-agenty* jako jeden skript (cs / en / de)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (inputs: Record<string, Uint8Array> = {}): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });
  beforeEach(() => clearProofs());

  for (const l of LANGS)
    it(`${l}: NATIVNÍ, J verified=1 origin=native, předat HOTOVO; STEP NATIVNÍ`, async () => {
      const script = one(agentPathBlocks(read(RULES[l])), "mncad")[0].lines.join("\n");
      const ws = new MemoryWorkspace();
      const h = hostOf();
      const t = formatRun(await runReport(ws, script, h), { protocol: "short" });
      expect(handover(t)?.slice(1), t).toEqual(["hotovo", "native"]);
      expect(jLine(t)).toMatch(/^J job=Z\d{8}-\w{4} verified=1 open=0 missing=0 cmd=ok solid=valid origin=native /);
      const h2 = hostOf();
      const e = formatRun(await runReport(ws, "export step", h2), { protocol: "short" });
      expect(jLine(e)).toMatch(/verified=1 .*origin=native export=ok /);
      const step = [...(h2.files as ReturnType<typeof memoryFileSink>).files.values()].find((f) => f.file.format === "step")!;
      expect(stepOriginOf(step.data)?.kind).toBe("native");
    }, 240_000);

  it("negativní kontrola: tentýž skript s importem hotového tělesa → S IMPORTEM, nikdy HOTOVO", async () => {
    const g = hostOf();
    await runReport(new MemoryWorkspace(), "kvádr 80 50 10\nexport step jako cizi", g);
    const cizi = [...(g.files as ReturnType<typeof memoryFileSink>).files.values()].find((f) => f.file.format === "step")!.data;
    const lines = one(agentPathBlocks(read(RULES.cs)), "mncad")[0].lines;
    const script = [lines[0], 'otevřít "cizi.step"', ...lines.slice(2)].join("\n");
    const t = formatRun(await runReport(new MemoryWorkspace(), script, hostOf({ "cizi.step": cizi })), { protocol: "short" });
    expect(handover(t)?.[1]).not.toBe("hotovo");
    expect(jLine(t)).toMatch(/origin=imported/);
  }, 240_000);
});

describe("CLI a MCP: ukázky z llms.txt a z instrukcí MCP serveru provedené skutečným svazkem", () => {
  let tmp: string;
  let cli: string;
  beforeAll(async () => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-w25c-docs-")));
    const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
    fs.mkdirSync(path.join(tmp, "dist"));
    cli = path.join(tmp, "dist", "mncad.mjs");
    await build.bundle({ outFile: cli });
  }, 180_000);
  afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const env = (): NodeJS.ProcessEnv => {
    const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: WASM, MNCAD_FONTS: FONTS, MNCAD_REPORT: "0", MNCAD_REPORT_URL: "http://127.0.0.1:9/", MNCAD_LANG: "cs", HOME: path.join(tmp, "home") }; // kolo 9 (msg): klíč pečeti zakázky (~/.mncad/job-key) jen v dočasném domově
    for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR"]) delete e[k];
    return e;
  };

  it("llms.txt: mncad-file + mncad-cli → HOTOVO / native, J verified=1; mncad overit = native", () => {
    const blocks = agentPathBlocks(read("llms.txt")).slice(0, 5); // česká sekce je první
    const p = path.join(tmp, "cli");
    fs.mkdirSync(p);
    for (const f of one(blocks, "mncad-file")) fs.writeFileSync(path.join(p, f.arg), f.lines.join("\n") + "\n");
    let last = "";
    for (const line of one(blocks, "mncad-cli")[0].lines) {
      const [bin, ...args] = words(line);
      expect(bin).toBe("mncad");
      expect(args).toContain("--out");
      const r = spawnSync(process.execPath, [cli, ...args], { cwd: p, env: env(), encoding: "utf8", timeout: 240_000 });
      expect(r.status, line + "\n" + r.stdout + r.stderr).toBe(0);
      last = r.stdout;
    }
    expect(handover(last)?.slice(1)).toEqual(["hotovo", "native"]);
    expect(jLine(last)).toMatch(/^J job=Z\d{8}-\w{4} verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=ok /);
    const step = /^F step "([^"]+)"/m.exec(last)![1];
    const doc = /^F mncad "([^"]+)"/m.exec(last)![1];
    const ov = spawnSync(process.execPath, [cli, "overit", path.join("mncad-out", step), path.join("mncad-out", doc)], { cwd: p, env: env(), encoding: "utf8", timeout: 240_000 });
    expect(ov.status, ov.stdout).toBe(0);
    expect(ov.stdout).toMatch(/verdict=native .* mismatch=0/);
  }, 600_000);

  it("instrukce MCP serveru: blok mncad-mcp → HOTOVO / native, J verified=1, STEP NATIVNÍ", async () => {
    const p = path.join(tmp, "mcp");
    fs.mkdirSync(p);
    const ch = spawn(process.execPath, [cli, "mcp", "--out", "mncad-out"], { cwd: p, env: env(), stdio: ["pipe", "pipe", "pipe"] });
    let buf = "";
    const waiting = new Map<number, (m: unknown) => void>();
    ch.stdout.setEncoding("utf8");
    ch.stdout.on("data", (d: string) => {
      buf += d;
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line) {
          const m = JSON.parse(line) as { id: number };
          waiting.get(m.id)?.(m);
        }
      }
    });
    let id = 0;
    const rpc = <T,>(method: string, params: unknown) =>
      new Promise<T>((res) => {
        waiting.set(++id, res as (m: unknown) => void);
        ch.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      });
    const init = await rpc<{ result: { instructions: string } }>("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    const calls = one(agentPathBlocks(init.result.instructions), "mncad-mcp")[0].lines.map((l) => JSON.parse(l) as { name: string; arguments: Record<string, unknown> });
    expect(calls.map((c) => c.name)).toEqual(["start", "run", "run", "export"]);
    const texts: string[] = [];
    for (const c of calls) {
      const r = await rpc<{ result: { content: { text: string }[] } }>("tools/call", c);
      texts.push(r.result.content.map((x) => x.text).join("\n"));
    }
    ch.stdin.end();
    await new Promise((r) => ch.once("close", r));
    expect(handover(texts[2])?.slice(1)).toEqual(["hotovo", "native"]);
    expect(jLine(texts[2])).toMatch(/verified=1 open=0 missing=0 cmd=ok solid=valid origin=native /);
    expect(jLine(texts[3])).toMatch(/verified=1 .*origin=native export=ok /);
    const steps = fs.readdirSync(path.join(p, "mncad-out")).filter((f) => f.endsWith(".step"));
    expect(steps).toHaveLength(1);
    expect(stepOriginOf(new Uint8Array(fs.readFileSync(path.join(p, "mncad-out", steps[0]))))?.kind).toBe("native");
  }, 600_000);
});
