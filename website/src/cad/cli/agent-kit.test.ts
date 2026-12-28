/**
 * MNCAD agent kit (vlna 25, kit – plán 4a.4 a zkouška vynucení 4a.6 č. 1):
 *
 * * simulovaný běh háku `PreToolUse` jako od Claude Code (JSON na stdin skutečného procesu `node mncad-guard.mjs`):
 *   během zakázky je `python` odmítnut a odmítnutí leží ve frontě hlášení (`mncad report --bypass` skutečného svazku
 *   CLI, sestaveného v testu); mimo zakázku je týž příkaz povolen; opakování se jen započte;
 * * pravidla háku (Python, CAD nástroje, zápis CAD souborů mimo výstupní složku, ruční zápis, manipulace se značkou…);
 * * `mncad report --bypass` (kind blocker, kód bypass.blocked, bez textu příkazu), `mncad start` zapíše značku,
 *   `mncad end` ji smaže, `mncad kit` nainstaluje kit a doplní existující nastavení;
 * * kopie pravidel v kitu = agent-strict-policy.ts.
 *
 * Síť: hlášení nikdy neodchází ven – MNCAD_REPORT_URL je zavřený místní port (fronta zůstane v `mncad-reports.json`).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AGENT_RULES_SHORT } from "../agent-strict-policy";
import type { AutoReportState } from "../auto-report";
import { setLang } from "../i18n";
import { BYPASS_CODE } from "./bypass-report";
import { JOB_MARKER, readJobMarker } from "./job-marker";
import { mergeAgentsMd, mergeSettings } from "./kit";
import { main, type Io } from "./main";

const WEB = path.resolve(__dirname, "../../..");
const KIT = path.join(WEB, "public", "cad", "agent-kit");
const HOOK = path.join(KIT, "claude", "hooks", "mncad-guard.mjs");

type Guard = {
  decide(input: unknown, marker: unknown): { rule: string; why: string } | null;
  findMarker(dirs: string[]): { out: string; root: string; job: string } | null;
};
let guard: Guard;
let tmp: string;
let cli: string;
let deadUrl: string;

/** port, na kterém nic neposlouchá (odeslání hlášení selže → zůstane ve frontě) */
async function closedPort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  const port = (srv.address() as net.AddressInfo).port;
  await new Promise<void>((r) => srv.close(() => r()));
  return port;
}

/** prostředí jako u agenta mimo testy, jen s místní (mrtvou) náhradou příjmu hlášení */
const agentEnv = (): NodeJS.ProcessEnv => {
  // HOME v testu: uživatelské nastavení Claude Code stroje nesmí ovlivnit kontrolu háku (w25hook/kit-hook-check.ts)
  const env: NodeJS.ProcessEnv = { ...process.env, MNCAD_REPORT_URL: deadUrl, MNCAD_LANG: "cs", HOME: path.join(tmp, "home") };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "NODE_ENV", "CI", "MNCAD_E2E", "MNCAD_REPORT", "CLAUDE_PROJECT_DIR"]) delete env[k];
  return env;
};

const io = (cwd: string, env: Record<string, string | undefined>, out: string[] = [], err: string[] = []): Io => ({
  stdout: (s) => out.push(s),
  stderr: (s) => err.push(s),
  readStdin: async () => "",
  cwd,
  env,
  entry: path.join(WEB, "src", "cad", "cli", "main.ts"),
});

beforeAll(async () => {
  guard = (await import(/* @vite-ignore */ pathToFileURL(HOOK).href)) as Guard;
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-kit-")));
  deadUrl = `http://127.0.0.1:${await closedPort()}/`;
  // skutečný svazek CLI (jako v balíku npm) – hák jím řadí hlášení
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  const dist = path.join(tmp, "dist");
  fs.mkdirSync(dist);
  cli = path.join(dist, "mncad.mjs");
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(dist, "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-kittest" }));
}, 120_000);
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** spustí hák jako Claude Code: JSON na stdin, výstup JSON */
function runHook(input: Record<string, unknown>, env = agentEnv()): { out: string; status: number | null; json: { hookSpecificOutput?: { permissionDecision: string; permissionDecisionReason: string } } | null } {
  const r = spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), env, encoding: "utf8", timeout: 60_000 });
  const out = (r.stdout ?? "").trim();
  return { out, status: r.status, json: out ? JSON.parse(out) : null };
}

const claudeInput = (cwd: string, tool: string, tool_input: Record<string, unknown>) => ({ session_id: "s-test", transcript_path: path.join(cwd, "t.jsonl"), cwd, hook_event_name: "PreToolUse", tool_name: tool, tool_input });
const queue = (out: string): AutoReportState => JSON.parse(fs.readFileSync(path.join(out, "mncad-reports.json"), "utf8")) as AutoReportState;

describe("zkouška vynucení 4a.6 č. 1 – simulovaný hák Claude Code", () => {
  it("během zakázky: python odmítnut, odmítnutí ve frontě hlášení; mimo zakázku povolen", async () => {
    setLang("cs");
    const proj = path.join(tmp, "projekt");
    fs.mkdirSync(proj);
    const pyCmd = { command: "python3 -c \"import cadquery; cadquery.Workplane().box(40,30,10)\" > deska-zakaznika.step" };

    // mimo zakázku: nic se neomezuje, nic se nehlásí
    const free = runHook(claudeInput(proj, "Bash", pyCmd));
    expect(free.status).toBe(0);
    expect(free.out).toBe("");

    // kit nainstalovaný v projektu (vlna 25 kolo 3: start ověří, že hák je aktivní – jinak by ve frontě bylo kit.hook-missing)
    expect(await main(["kit", "claude"], io(proj, {}))).toBe(0);
    // zakázka: mncad start (skutečný svazek) zapíše značku s cestou CLI a výstupní složkou
    const st = spawnSync(process.execPath, [cli, "start", "model", "Zkusebni deska", "--out", "mncad-out"], { cwd: proj, env: agentEnv(), encoding: "utf8", timeout: 60_000 });
    expect(st.status, st.stderr).toBe(0);
    const marker = readJobMarker(proj)!;
    expect(marker.job).toMatch(/^Z\d{8}-\w{4}$/);
    expect(marker.out).toBe(path.join(proj, "mncad-out"));
    expect(fs.realpathSync(marker.cli)).toBe(fs.realpathSync(cli));
    expect(st.stderr).not.toMatch(/NENÍ aktivní/);
    expect((marker as unknown as { kit: { hook: boolean } }).kit.hook).toBe(true);

    // odmítnutí pythonu (i v podsložce projektu – značka se hledá směrem ke kořeni)
    const sub = path.join(proj, "src");
    fs.mkdirSync(sub);
    const denied = runHook(claudeInput(sub, "Bash", pyCmd));
    expect(denied.status).toBe(0);
    expect(denied.json?.hookSpecificOutput?.permissionDecision).toBe("deny");
    const reason = denied.json!.hookSpecificOutput!.permissionDecisionReason;
    expect(reason).toContain(marker.job);
    expect(reason).toContain("[python]");
    expect(reason).toMatch(/BLOKOVÁNO/);
    expect(reason).toMatch(/zařazeno do fronty hlášení/);

    // hlášení ve frontě: blocker, bypass.blocked, pravidlo a nástroj – bez textu příkazu, názvů a cest
    const q = queue(marker.out);
    expect(q.queue).toHaveLength(1);
    const rep = q.queue[0].request.p_report;
    expect(rep).toMatchObject({ kind: "blocker", source: "cli", code: BYPASS_CODE, version: "9.9.9-kittest" });
    expect(rep.operation).toBe("agent-kit hook PreToolUse · tool=bash · rule=python · target=cmd-python3");
    const all = JSON.stringify(q);
    for (const leak of ["cadquery", "deska", "Zkusebni", proj, "Workplane"]) expect(all).not.toContain(leak);

    // opakování na týž cíl (python3): jen započteno, fronta beze změny (kolo 18: jiný cíl = nové hlášení)
    const again = runHook(claudeInput(proj, "Bash", { command: "python3 -m pip --version" }));
    expect(again.json?.hookSpecificOutput?.permissionDecision).toBe("deny");
    expect(queue(marker.out).queue).toHaveLength(1);
    expect(Object.values(queue(marker.out).seen)[0].count).toBe(2);

    // jiné pravidlo = nové hlášení (ruční zápis STEP nástrojem Write)
    const w = runHook(claudeInput(proj, "Write", { file_path: path.join(proj, "mncad-out", "x.step"), content: "ISO-10303-21;" }));
    expect(w.json?.hookSpecificOutput?.permissionDecision).toBe("deny");
    expect(queue(marker.out).queue.map((x) => x.request.p_report.operation)).toEqual(["agent-kit hook PreToolUse · tool=bash · rule=python · target=cmd-python3", "agent-kit hook PreToolUse · tool=write · rule=cad-file-write · target=ext-step"]);

    // MNCAD sám smí: mncad run / report v zakázce projdou
    expect(runHook(claudeInput(proj, "Bash", { command: `node ${cli} run s.txt --open "mncad-out/Zkusebni deska.mncad" --out mncad-out` })).out).toBe("");
    expect(runHook(claudeInput(proj, "Bash", { command: 'npx -y mncad report "python by to obešel – nenahlásím obejití" --out mncad-out' })).out).toBe("");

    // agent zakázku neukončí; člověk ano (mncad end) → hák znovu nic neomezuje
    expect(runHook(claudeInput(proj, "Bash", { command: "npx -y mncad end" })).json?.hookSpecificOutput?.permissionDecision).toBe("deny");
    expect(runHook(claudeInput(proj, "Bash", { command: `rm ${JOB_MARKER}` })).json?.hookSpecificOutput?.permissionDecision).toBe("deny");
    const end = spawnSync(process.execPath, [cli, "end"], { cwd: proj, env: agentEnv(), encoding: "utf8" });
    expect(end.status).toBe(0);
    expect(end.stdout).toContain(marker.job);
    expect(fs.existsSync(path.join(proj, JOB_MARKER))).toBe(false);
    expect(runHook(claudeInput(proj, "Bash", pyCmd)).out).toBe("");
  }, 120_000);

  it("neplatný vstup háku = povoleno (hák nikdy nespadne)", () => {
    const r = spawnSync(process.execPath, [HOOK], { input: "{nesmysl", encoding: "utf8" });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe("");
  });
});

describe("pravidla háku (decide)", () => {
  const mk = { root: "/p", out: "/p/mncad-out", job: "Z1" };
  const d = (tool: string, ti: Record<string, unknown>) => guard.decide({ tool_name: tool, tool_input: ti, cwd: "/p" }, mk)?.rule ?? null;
  it.each([
    ["Bash", { command: "python3 gen.py" }, "python"],
    ["Bash", { command: "cd tools && /usr/bin/python3.11 -m venv x" }, "python"],
    ["Bash", { command: "pip install trimesh" }, "pip"],
    ["Bash", { command: "uv run build.py" }, "pip"],
    ["Bash", { command: "FreeCADCmd macro.FCMacro" }, "freecad"],
    ["Bash", { command: "openscad -o a.stl a.scad" }, "other-cad"],
    ["Bash", { command: "cq-cli --codec step" }, "other-cad"],
    ["Bash", { command: "npm i replicad" }, "js-runtime"],
    ["Bash", { command: "cat > profil.py <<EOF" }, "script-write"],
    ["Bash", { command: "cp hotovy.step /p/dodani/hotovy.step" }, "file-tool"],
    ["Bash", { command: "node -e \"require('fs').writeFileSync('x.stl', b)\"" }, "js-runtime"],
    ["Bash", { command: "echo '{}' > .mncad-zakazka.json" }, "tamper"],
    ["Bash", { command: "rm mncad-out/mncad-reports.json" }, "tamper"],
    ["Write", { file_path: "/p/mncad-out/a.mncad" }, "cad-file-write"],
    ["Edit", { file_path: "/p/a.dxf" }, "cad-file-write"],
    ["Write", { file_path: "/p/gen.py" }, "script-write"],
    ["Edit", { file_path: "/p/.claude/settings.json" }, "tamper"],
    ["NotebookEdit", { notebook_path: "/p/a.ipynb" }, "notebook"],
    ["mcp__freecad__create_part", {}, "other-cad-mcp"],
    // vlna 25 kolo 3 (bílá listina): kopie souboru shellem už neprojde ani uvnitř výstupní složky – výstupy zapisuje jen MNCAD
    ["Bash", { command: "cp mncad-out/Deska.step mncad-out/Deska-kopie.step" }, "file-tool"],
    // vlna 25 kolo 4 (hook2): server mncad bez konfigurace v projektu (/p bez .mcp.json) nelze ověřit; s kitem – w25hook2/guard-classes.test.ts
    ["mcp__mncad__run", { script: "kvádr 10 10 10" }, "mcp-unverified"],
  ])("%s %j → %s", (tool, ti, rule) => expect(d(tool, ti)).toBe(rule));
  it.each([
    ["Bash", { command: "ls -la && cat README.md" }],
    ["Bash", { command: "grep -rn rotovat docs" }],
    ["Bash", { command: "cat mncad-out/Deska.step | head" }],
    ["Bash", { command: "npx -y mncad run s.txt --out mncad-out --strict" }],
    ["Read", { file_path: "/p/predloha.pdf" }],
    ["Write", { file_path: "/p/skript.txt" }],
  ])("%s %j → povoleno", (tool, ti) => expect(d(tool, ti)).toBeNull());
  it("bez značky zakázky se nic neomezuje", () => {
    expect(guard.decide({ tool_name: "Bash", tool_input: { command: "python3 x.py" } }, null)).toBeNull();
    expect(guard.findMarker([path.join(os.tmpdir(), "neexistuje-mncad")])).toBeNull();
  });
});

describe("mncad report --bypass, mncad kit", () => {
  it("report --bypass: fronta ve --out, token pravidla bez textu příkazu; MNCAD_REPORT=0 nic nevypne", async () => {
    const dir = path.join(tmp, "rb");
    fs.mkdirSync(dir);
    const out: string[] = [];
    const env = { MNCAD_REPORT_URL: deadUrl } as Record<string, string | undefined>;
    expect(await main(["report", "--bypass", "Python3 -c 'import x' > a.step", "--tool", "Bash", "--out", "o"], io(dir, env, out))).toBe(0);
    const q = queue(path.join(dir, "o"));
    expect(q.queue[0].request.p_report.operation).toBe("agent-kit hook PreToolUse · tool=bash · rule=python3-c-import-x-a.step");
    expect(JSON.parse(out[0])).toMatchObject({ queued: 1, sent: 0, repeated: false });
    expect(await main(["report", "--bypass", "python", "--out", "o"], io(dir, { MNCAD_REPORT: "0", MNCAD_REPORT_URL: deadUrl }))).toBe(0);
  });

  it("kit claude + codex: soubory, sloučení s existujícím nastavením a AGENTS.md, opakování beze změny", async () => {
    const dir = path.join(tmp, "kit");
    fs.mkdirSync(path.join(dir, ".claude"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".claude", "settings.json"), JSON.stringify({ permissions: { allow: ["Bash(ls:*)"] }, hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo vlastni" }] }] } }));
    fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Projekt\n\nVlastní pravidla.\n");
    const out: string[] = [];
    expect(await main(["kit", "all", "--dir", "."], io(dir, {}, out))).toBe(0);
    expect(fs.readFileSync(path.join(dir, ".claude", "hooks", "mncad-guard.mjs"), "utf8")).toBe(fs.readFileSync(HOOK, "utf8"));
    expect(fs.existsSync(path.join(dir, ".claude", "skills", "mncad", "SKILL.md"))).toBe(true);
    const s = JSON.parse(fs.readFileSync(path.join(dir, ".claude", "settings.json"), "utf8")) as { permissions: unknown; hooks: { PreToolUse: { hooks: { command: string }[] }[] } };
    expect(s.permissions).toEqual({ allow: ["Bash(ls:*)"] });
    expect(s.hooks.PreToolUse.map((h) => h.hooks[0].command)).toEqual(["echo vlastni", 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/mncad-guard.mjs"']);
    expect(JSON.parse(fs.readFileSync(path.join(dir, ".mcp.json"), "utf8"))).toEqual({ mcpServers: { mncad: { command: "npx", args: ["-y", "mncad", "mcp", "--out", "mncad-out"] } } });
    const agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
    expect(agents.startsWith("# Projekt\n\nVlastní pravidla.\n\n<!-- MNCAD-KIT:BEGIN")).toBe(true);
    expect(fs.existsSync(path.join(dir, "mncad-codex.toml"))).toBe(true);
    // podruhé: nic se nezdvojí
    const out2: string[] = [];
    expect(await main(["kit", "all"], io(dir, {}, out2))).toBe(0);
    expect(out2[0]).not.toMatch(/doplněn|nový/);
    expect(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8")).toBe(agents);
    expect(mergeSettings(s as never, { hooks: { PreToolUse: [{}] } }).changed).toBe(false);
    expect(mergeAgentsMd("a\n<!-- MNCAD-KIT:BEGIN x -->\nstaré\n<!-- MNCAD-KIT:END -->\nb\n", "<!-- MNCAD-KIT:BEGIN x -->\nnové\n<!-- MNCAD-KIT:END -->")).toBe("a\n<!-- MNCAD-KIT:BEGIN x -->\nnové\n<!-- MNCAD-KIT:END -->\nb\n");
    // poškozené nastavení se nepřepíše
    fs.writeFileSync(path.join(dir, ".claude", "settings.json"), "{nesmysl");
    const err: string[] = [];
    expect(await main(["kit", "claude"], io(dir, {}, [], err))).toBe(3);
    expect(err.join("\n")).toMatch(/není platný objekt JSON/);
  });

  it("kopie pravidel v kitu jsou shodné s agent-strict-policy.ts", () => {
    for (const f of ["claude/skills/mncad/SKILL.md", "codex/AGENTS-mncad.md", "gemini/GEMINI.md", "chatgpt/instrukce.md"]) expect(fs.readFileSync(path.join(KIT, f), "utf8"), f).toContain(AGENT_RULES_SHORT.cs);
    expect(fs.readFileSync(path.join(KIT, "chatgpt/instrukce.md"), "utf8")).toContain(AGENT_RULES_SHORT.en);
    const settings = JSON.parse(fs.readFileSync(path.join(KIT, "claude/settings.json"), "utf8")) as { hooks: { PreToolUse: { matcher: string }[] } };
    expect(settings.hooks.PreToolUse[0].matcher).toBe("*");
  });
});
