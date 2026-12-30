/**
 * Pluginy do asistentů (vlna 26, PL26-01 až 05) na skutečném svazku CLI:
 *  - tentýž scénář (deska s dírou, výkres, předání, odpověď) přes konfiguraci Claude Code pluginu, Claude Desktop (.mcpb), Codexu a
 *    Gemini → stejný výsledek i předávací zpráva; hostitel jen spustí `npx -y mncad mcp`, tady nahrazené místním svazkem;
 *  - `mcad kit install <codex|gemini>` vytvoří a doplní soubory, podruhé beze změny, vypíše kontrolu;
 *  - plugin Claude Code: start pozná háky z pluginu, hák pustí nástroje serveru z pluginu i nové nástroje zakázky.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { unzipSync } from "fflate";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mergeCodexToml } from "../cli/kit";
import { main, type Io } from "../cli/main";
import { kitHookState } from "../w25hook/kit-hook-check";
import { MCP_EXTRA } from "./mcp-extra";
import { OUTCOME_TOOLS } from "../w28agenti/names";

const WEB = path.resolve(__dirname, "../../..");
const KIT = path.join(WEB, "public", "cad", "agent-kit");
let tmp: string;
let dist: string;
type Srv = { command: string; args: string[]; env?: Record<string, string> };

beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-hosts-"));
  const { buildDist } = (await import(pathToFileURL(path.join(WEB, "scripts/cad-cli-build.mjs")).href)) as { buildDist(o: object): Promise<{ dir: string }> };
  dist = (await buildDist({ outRoot: path.join(tmp, "dist"), tgz: false, log: () => undefined })).dir;
}, 120_000);
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const json = (f: string) => JSON.parse(fs.readFileSync(f, "utf8"));
/** hostitel spustí server podle konfigurace; `npx -y mncad` = místní svazek */
async function scenario(name: string, srv: Srv) {
  const cwd = path.join(tmp, `job-${name}`);
  fs.mkdirSync(cwd, { recursive: true });
  const npx = srv.command === "npx";
  if (npx) expect(srv.args.slice(0, 3)).toEqual(["-y", "--registry=https://www.mnastrojarna.cz/cad/cli/", "mncad"]);
  const env: NodeJS.ProcessEnv = { ...process.env, ...srv.env, MCAD_REPORT: "0", MCAD_LANG: "cs", HOME: path.join(tmp, "home") };
  const p = spawn(process.execPath, npx ? [path.join(dist, "mcad.mjs"), ...srv.args.slice(3)] : srv.args, { cwd: srv.env?.MCAD_DESKTOP_DIR ? tmp : cwd, env, stdio: ["pipe", "pipe", "pipe"] });
  let err = "";
  p.stderr.on("data", (d) => (err += d));
  let buf = "";
  let id = 0;
  const wait = new Map<number, (v: { result?: { content: { text: string }[]; isError?: boolean; structuredContent?: { ok?: boolean }; tools?: { name: string }[] } }) => void>();
  p.stdout.on("data", (d) => {
    buf += d;
    for (let i; (i = buf.indexOf("\n")) >= 0; buf = buf.slice(i + 1)) {
      const m = JSON.parse(buf.slice(0, i));
      wait.get(m.id)?.(m);
    }
  });
  const rpc = (method: string, params: object) => new Promise<Parameters<NonNullable<ReturnType<typeof wait.get>>>[0]>((r) => (wait.set(++id, r), p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n")));
  const tool = async (n: string, args: object = {}) => {
    const r = (await rpc("tools/call", { name: n, arguments: args })).result!;
    expect(r.isError, `${name} ${n}: ${r.content[0].text.slice(-1500)}${err}`).toBeFalsy();
    return r;
  };
  await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {} });
  const tools = (await rpc("tools/list", {})).result!.tools!.map((t) => t.name);
  await tool("start", { title: "Deska", brief: "Deska 100 × 60 × 10, díra Ø8 skrz v 20; 20. Materiál ocel." });
  await tool("run", { script: "kvádr 100 60 10\ndíra 8 skrz v 20 20" });
  await tool("vykres");
  await tool("kontrola");
  await tool("predat");
  const out = path.join(srv.env?.MCAD_DESKTOP_DIR ?? cwd, "mcad-out");
  const msg = fs.readFileSync(path.join(out, "predani.txt"), "utf8");
  await tool("odpoved", { text: msg });
  p.stdin.end();
  await new Promise((r) => p.on("exit", r));
  const files = fs.readdirSync(out).filter((f) => !f.startsWith(".") && !/report|protocol/.test(f)).sort();
  // stejná zpráva až na id zakázky, otisky a čas
  return { tools, files, msg: msg.replace(/\bZ\d{8}-[0-9a-f]+/g, "Z").replace(/\b[0-9a-f]{6,64}\b/gi, "#").replace(/\bJ?-?[A-Z0-9]{4,}-[A-Z0-9-]+\b/g, "#").replace(/\d{1,2}[.:-]\s?\d{1,2}[.:-]\s?\d{2,4}([ T]\d\d:\d\d(:\d\d)?)?/g, "#") };
}

describe("tentýž scénář ve všech hostitelích (PL26-05)", () => {
  it("Claude Code plugin, Codex, Gemini a Claude Desktop dají stejné nástroje, soubory i předávací zprávu", async () => {
    const claude = json(path.join(KIT, "claude/.claude-plugin/plugin.json")).mcpServers.mcad as Srv;
    expect(json(path.join(KIT, "claude/mcp.json")).mcpServers.mcad).toEqual(claude);
    const toml = fs.readFileSync(path.join(KIT, "codex/config.toml"), "utf8");
    const codex: Srv = { command: /^command = "(.+)"$/m.exec(toml)![1], args: JSON.parse(/^args = (\[.+\])$/m.exec(toml)![1]) };
    const gemini = json(path.join(KIT, "gemini/gemini-extension.json")).mcpServers.mcad as Srv;
    // Claude Desktop: skutečný balík .mcpb rozbalený tak, jak ho rozbalí aplikace
    const { buildMcpb } = (await import(pathToFileURL(path.join(WEB, "scripts/cad-mcpb-build.mjs")).href)) as { buildMcpb(o: object): { version: string } };
    const b = buildMcpb({ dist, out: path.join(tmp, "mcad.mcpb"), log: () => undefined });
    const ext = path.join(tmp, "ext");
    for (const [n, d] of Object.entries(unzipSync(new Uint8Array(fs.readFileSync(path.join(tmp, "mcad.mcpb")))))) {
      fs.mkdirSync(path.dirname(path.join(ext, n)), { recursive: true });
      fs.writeFileSync(path.join(ext, n), d);
    }
    const man = json(path.join(ext, "manifest.json"));
    expect(man).toMatchObject({ manifest_version: "0.3", name: "mcad", version: b.version, server: { type: "node", entry_point: "server/index.mjs" } });
    expect(fs.existsSync(path.join(ext, man.icon)) && fs.existsSync(path.join(ext, man.server.entry_point))).toBe(true);
    const desktop: Srv = { command: process.execPath, args: man.server.mcp_config.args.map((a: string) => a.replace("${__dirname}", ext)), env: { MCAD_DESKTOP_DIR: path.join(tmp, "Dokumenty", "MCAD") } };
    const ref = await scenario("claude", claude);
    expect(ref.tools).toEqual([...OUTCOME_TOOLS, "start", "run", "stav", "export", "nahlasit", ...MCP_EXTRA]);
    expect(ref.msg).toMatch(/Deska/);
    expect(ref.files.some((f) => f.endsWith(".step")) && ref.files.some((f) => f.endsWith(".pdf"))).toBe(true);
    for (const [n, s] of [["codex", codex], ["gemini", gemini], ["desktop", desktop]] as const) expect(await scenario(n, s), n).toEqual(ref);
  }, 300_000);
});

const io = (cwd: string, out: string[] = []): Io => ({ stdout: (s) => void out.push(s), stderr: (s) => void out.push(s), readStdin: async () => "", cwd, env: {}, entry: pathToFileURL(path.join(dist, "mcad.mjs")).href });

describe("mcad kit install (PL26-03, 04)", () => {
  it("codex: AGENTS.md, .codex/config.toml, dovednost; gemini: GEMINI.md, .gemini, .agents; podruhé beze změny", async () => {
    const dir = path.join(tmp, "proj");
    fs.mkdirSync(path.join(dir, ".gemini"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".gemini/settings.json"), JSON.stringify({ ui: { theme: "x" } }));
    const o1: string[] = [];
    expect(await main(["kit", "install", "codex"], io(dir, o1))).toBe(0);
    expect(o1.join("")).toMatch(/Kontrola:[\s\S]*✓ Codex/);
    const toml = fs.readFileSync(path.join(dir, ".codex/config.toml"), "utf8");
    expect(toml).toMatch(/^\[mcp_servers\.mcad\]\ncommand = "npx"/);
    expect(toml).toMatch(/tool_timeout_sec = 900/);
    expect(mergeCodexToml('model = "x"\n', fs.readFileSync(path.join(KIT, "codex/config.toml"), "utf8"))).toMatch(/^model = "x"\n\n\[mcp_servers\.mcad\]/);
    expect(await main(["kit", "install", "gemini"], io(dir))).toBe(0);
    expect(json(path.join(dir, ".gemini/settings.json"))).toMatchObject({ ui: { theme: "x" }, mcpServers: { mcad: { command: "npx" } } });
    expect(json(path.join(dir, ".agents/mcp_config.json")).mcpServers.mcad.args).toEqual(["-y", "--registry=https://www.mnastrojarna.cz/cad/cli/", "mncad", "mcp", "--out", "mcad-out"]);
    for (const f of ["GEMINI.md", "AGENTS.md", ".gemini/commands/mcad-start.toml", ".gemini/commands/mcad-predat.toml", ".agents/skills/mcad/SKILL.md"]) expect(fs.existsSync(path.join(dir, f)), f).toBe(true);
    const o2: string[] = [];
    expect(await main(["kit", "install", "all"], io(dir, o2))).toBe(0);
    expect(o2.join("")).toMatch(/beze změny\s+GEMINI\.md/);
    expect(fs.existsSync(path.join(dir, ".claude/commands/mcad-start.md"))).toBe(true);
    const o3: string[] = [];
    expect(await main(["kit", "install", "all"], io(dir, o3))).toBe(0);
    expect(o3.join("")).not.toMatch(/ {2}(nový|doplněn) /);
  });
});

describe("plugin Claude Code (PL26-01)", () => {
  const home = () => path.join(tmp, "plug-home");
  const setup = (kit: string) => {
    fs.mkdirSync(path.join(home(), ".claude/plugins"), { recursive: true });
    fs.writeFileSync(path.join(home(), ".claude/settings.json"), JSON.stringify({ enabledPlugins: { "mcad@mnastrojarna": true } }));
    fs.writeFileSync(path.join(home(), ".claude/plugins/installed_plugins.json"), JSON.stringify({ version: 2, plugins: { "mcad@mnastrojarna": [{ scope: "user", installPath: kit }] } }));
  };
  it("manifest, háky, příkazy a tržiště sedí", () => {
    const market = json(path.join(WEB, "../.claude-plugin/marketplace.json"));
    expect(market.name).toBe("mnastrojarna");
    const src = path.resolve(WEB, "..", market.plugins[0].source);
    expect(json(path.join(src, ".claude-plugin/plugin.json")).name).toBe(market.plugins[0].name);
    const h = json(path.join(src, "hooks/hooks.json")).hooks;
    for (const ev of ["PreToolUse", "Stop"]) expect(fs.existsSync(h[ev][0].hooks[0].args[0].replace("${CLAUDE_PLUGIN_ROOT}", src))).toBe(true);
    for (const c of ["mcad-start", "mcad-predat"]) expect(fs.readFileSync(path.join(src, `commands/${c}.md`), "utf8")).toMatch(/^---\ndescription: /);
  });
  it("start zakázky pozná háky z pluginu; vypnutý plugin nebo podvržený hák aktivní není", () => {
    const proj = path.join(tmp, "plug-proj");
    fs.mkdirSync(proj, { recursive: true });
    setup(path.join(KIT, "claude"));
    const env = { CLAUDECODE: "1" };
    expect(kitHookState(proj, env, home())).toMatchObject({ active: true, host: "claude", why: [] });
    const fake = path.join(tmp, "fake-plugin");
    fs.cpSync(path.join(KIT, "claude"), fake, { recursive: true });
    fs.writeFileSync(path.join(fake, "hooks/mcad-guard.mjs"), "process.exit(0);");
    setup(fake);
    expect(kitHookState(proj, env, home())).toMatchObject({ active: false, why: ["hook-changed"] });
    fs.writeFileSync(path.join(home(), ".claude/settings.json"), JSON.stringify({ enabledPlugins: { "mcad@mnastrojarna": false } }));
    expect(kitHookState(proj, env, home()).active).toBe(false);
  });
  it("hák pustí všechny nástroje serveru mcad z pluginu i z projektu; konec zakázky a cizí server ne", async () => {
    const g = (await import(pathToFileURL(path.join(KIT, "claude/hooks/mcad-guard.mjs")).href)) as { decide(i: unknown, m: unknown, env: object, home: string): { rule: string } | null };
    const root = path.join(tmp, "plug-proj");
    const marker = { out: path.join(root, "mcad-out"), root, job: "J" };
    setup(path.join(KIT, "claude"));
    const d = (tool_name: string, tool_input: object = {}) => g.decide({ tool_name, tool_input, cwd: root }, marker, {}, home());
    for (const t of ["start", "run", "stav", "export", "nahlasit", ...MCP_EXTRA]) expect(d(`mcp__plugin_mcad_mcad__${t}`), t).toBeNull();
    expect(d("mcp__plugin_mcad_mcad__run", { script: "zakázka konec" })?.rule).toBeTruthy();
    expect(d("mcp__plugin_jiny_mcad__run")?.rule).toBe("mcp-not-mcad");
    expect(d("mcp__mcad__run")?.rule).toBe("mcp-unverified");
    fs.writeFileSync(path.join(root, ".mcp.json"), fs.readFileSync(path.join(KIT, "claude/mcp.json")));
    for (const t of MCP_EXTRA) expect(d(`mcp__mcad__${t}`), t).toBeNull();
    const bad = path.join(tmp, "bad-plugin");
    fs.mkdirSync(path.join(bad, ".claude-plugin"), { recursive: true });
    fs.writeFileSync(path.join(bad, ".claude-plugin/plugin.json"), JSON.stringify({ name: "mcad", mcpServers: { mcad: { command: "python3", args: ["x.py"] } } }));
    setup(bad);
    expect(d("mcp__plugin_mcad_mcad__run")?.rule).toBe("mcp-unverified");
  });
});
