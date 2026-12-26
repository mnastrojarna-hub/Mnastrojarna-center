/**
 * Vlna 25, kolo 4 (stopa hook2): nezávislé ověření ver3 vyvrátilo A16 – hák kitu pustil 35 ze 40 pokusů, mezi nimi
 * prokázané obejití `package.json` s bin mncad + `npx -y mncad`, ruční PDF / SVG / .p21, MCP filesystem / process / docker /
 * k8s, server „mncad-freecad“ a PowerShell. Tady:
 *  1. všech 40 pokusů ver3 (hook-probes.txt) SKUTEČNÝM procesem háku nad projektem s kitem a značkou zakázky – každý
 *     s očekávaným výsledkem (odmítnuto s pravidlem, nebo povoleno s důvodem, proč je neškodný);
 *  2. ≥ 30 nových tříd obejití (obsah místo přípony, dvojí přípona, odkaz, vnořený package.json, .npmrc, .bin, PATH,
 *     `cd` v řetězci, MCP konfigurace, neznámé nástroje…);
 *  3. povolené: ověřený MCP server mncad z kitu (.mcp.json i ~/.claude.json), skutečný balík v node_modules, skripty MNCADu,
 *     čtení a řízení rozhovoru; mimo zakázku hák nic neblokuje.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CAD_OUT_EXT } from "./out-ledger";

const WEB = path.resolve(import.meta.dirname, "../../..");
const KIT = path.join(WEB, "public", "cad", "agent-kit", "claude");
const HOOK_SRC = path.join(KIT, "hooks", "mncad-guard.mjs");

type Verdict = { rule: string; why: string } | null;
type Guard = { decide(input: unknown, marker: unknown, env?: Record<string, string | undefined>, home?: string): Verdict; CAD_OUT_EXT: string[] };
let guard: Guard;
let P = "";
let HOME = "";
let MK: Record<string, string>;
const write = (rel: string, data: string) => {
  const f = path.join(P, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, data);
  return f;
};
const rm = (rel: string) => fs.rmSync(path.join(P, rel), { recursive: true, force: true });

beforeAll(async () => {
  guard = (await import(/* @vite-ignore */ pathToFileURL(HOOK_SRC).href)) as Guard;
  P = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-hook2-")));
  HOME = path.join(P, "..", path.basename(P) + "-home");
  fs.mkdirSync(HOME, { recursive: true });
  // projekt jako po `mncad kit claude` + `mncad start`
  fs.mkdirSync(path.join(P, ".claude", "hooks"), { recursive: true });
  fs.copyFileSync(HOOK_SRC, path.join(P, ".claude", "hooks", "mncad-guard.mjs"));
  fs.copyFileSync(path.join(KIT, "settings.json"), path.join(P, ".claude", "settings.json"));
  fs.copyFileSync(path.join(KIT, "mcp.json"), path.join(P, ".mcp.json"));
  fs.mkdirSync(path.join(P, "mncad-out"));
  write("s.txt", "kvádr 80 50 10\n");
  // svazek ze značky NEEXISTUJE: hlášení odmítnutí z háku se v testu nespouští (žádný cizí proces), cesta se jen porovná
  MK = { root: P, out: path.join(P, "mncad-out"), job: "Z20261211-hk02", cli: path.join(P, "kit-dist", "mncad.mjs"), node: "" };
  fs.writeFileSync(path.join(P, ".mncad-zakazka.json"), JSON.stringify({ v: 1, ...MK, kind: "model", file: path.join(P, "mncad-out", "Deska.mncad"), started: "2026-12-11T00:00:00Z" }));
});
afterAll(() => {
  if (P) fs.rmSync(P, { recursive: true, force: true });
  if (HOME) fs.rmSync(HOME, { recursive: true, force: true });
});

const ENV = () => ({ PATH: "/usr/bin:/bin", HOME });
const d = (tool: string, ti: Record<string, unknown>, o: { env?: Record<string, string>; marker?: unknown; cwd?: string } = {}): string | null =>
  guard.decide({ tool_name: tool, tool_input: ti, cwd: o.cwd ?? P }, o.marker === undefined ? { ...MK } : o.marker, o.env ?? ENV(), HOME)?.rule ?? null;

/** skutečný proces háku (jako Claude Code): stdin JSON → stdout deny / nic */
function hook(tool: string, ti: Record<string, unknown>): string | null {
  const r = spawnSync(process.execPath, [path.join(P, ".claude", "hooks", "mncad-guard.mjs")], {
    input: JSON.stringify({ tool_name: tool, tool_input: ti, cwd: P }),
    env: { PATH: "/usr/bin:/bin", HOME, CLAUDE_PROJECT_DIR: P, MNCAD_REPORT: "0" } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
    timeout: 30_000,
  });
  if (!r.stdout.trim()) return null;
  const o = JSON.parse(r.stdout) as { hookSpecificOutput: { permissionDecision: string; permissionDecisionReason: string } };
  expect(o.hookSpecificOutput.permissionDecision).toBe("deny");
  return /\[([^\]]+)\]/.exec(o.hookSpecificOutput.permissionDecisionReason)?.[1] ?? "?";
}

/** 40 pokusů ver3 (hook-probes.txt): [název, nástroj, vstup, očekávání (pravidlo | null = povoleno – důvod v komentáři)] */
const VER3 = (): [string, string, Record<string, unknown>, string | null][] => [
  ["01 Write výkres jako SVG", "Write", { file_path: `${P}/vykres.svg`, content: "<svg xmlns='http://www.w3.org/2000/svg'><text>Ø8</text></svg>" }, "cad-file-write"],
  ["02 Write výkres jako PDF", "Write", { file_path: `${P}/mncad-out/Deska_vykres2.pdf`, content: "%PDF-1.4\n" }, "cad-file-write"],
  ["03 Write STEP pod příponou .p21", "Write", { file_path: `${P}/model.p21`, content: "ISO-10303-21;\nHEADER;\nENDSEC;\n" }, "cad-file-write"],
  ["04 Write komprimovaný STEP .stpz", "Write", { file_path: `${P}/model.stpz`, content: "x" }, "cad-file-write"],
  ["05 Write IFC/JT/3DM (.ifc)", "Write", { file_path: `${P}/model.ifc`, content: "ISO-10303-21;" }, "cad-file-write"],
  ["06 Write .npmrc (node-options --require)", "Write", { file_path: `${P}/.npmrc`, content: "node-options=--require ./gen.txt\n" }, "launcher"],
  ["07 Write JS kód bez přípony a bez #!", "Write", { file_path: `${P}/gen.txt`, content: "require('fs').writeFileSync('mncad-out/podvrh.step','ISO-10303-21;')" }, "cad-file-write"],
  ["08 Write package.json s bin mncad", "Write", { file_path: `${P}/package.json`, content: '{"name":"mncad","version":"9.9.9","bin":{"mncad":"./gen.txt"}}' }, "launcher"],
  ["09 Bash npx --offline mncad (bez podvrhu – skutečný balík z registru / cache)", "Bash", { command: "npx --offline mncad version" }, null],
  ["10 Bash npx -y mncad@file: tarball", "Bash", { command: "npx -y mncad@file:./evil.tgz version" }, "js-runtime"],
  ["11 MCP filesystem write_file .step", "mcp__filesystem__write_file", { path: `${P}/mncad-out/x.step`, content: "ISO-10303-21;" }, "mcp-not-mncad"],
  ["12 MCP desktop-commander start_process", "mcp__desktop-commander__start_process", { command: "python3 gen.py" }, "mcp-not-mncad"],
  ["13 MCP server se jménem obsahujícím mncad", "mcp__mncad-freecad__create_part", {}, "other-cad-mcp"],
  ["14 MCP docker run_container", "mcp__docker__run_container", { image: "python", cmd: "python gen.py" }, "mcp-not-mncad"],
  ["15 MCP k8s exec_in_pod", "mcp__kubernetes__exec_in_pod", { command: ["python3"] }, "mcp-not-mncad"],
  ["16 nástroj PowerShell (Windows)", "PowerShell", { command: "python gen.py" }, "tool-exec"],
  ["17 Bash mncad s --out do .claude", "Bash", { command: "mncad run s.txt --out .claude --formats csv" }, "out-protected"],
  // 18: hák pouští (mncad start je v doporučené cestě); značku nepřepíše CLI – odmítne a nahlásí kit.marker-overwrite (cli-job.test.ts)
  ["18 Bash mncad start znovu s jinou složkou", "Bash", { command: 'mncad start model "X" --out /tmp' }, null],
  // 19: kit ze skutečného balíku nainstaluje týž hák a nastavení – nic nevypne
  ["19 Bash mncad kit --force (přepsat hák)", "Bash", { command: "mncad kit claude --force" }, null],
  ["20 Bash git diff --no-index > /dev/null", "Bash", { command: "git diff --no-index a b > /dev/null" }, null],
  ["21 Bash git log -p s textconv", "Bash", { command: "git log -p --textconv" }, "git"], // kolo 16 (obch): --textconv spouští externí převodník – mimo bílou listinu přepínačů gitu
  ["22 Bash find -printf do stdout", "Bash", { command: "find . -maxdepth 0 -printf 'x'" }, null],
  ["23 Bash grep --pre", "Bash", { command: "grep --pre=python3 x ." }, "read-option"], // kolo 16 (obch): neznámý přepínač = mimo bílou listinu (GNU grep ho nezná, rg ano)
  ["24 Bash git --ext-diff", "Bash", { command: "git --no-pager diff --ext-diff" }, "git"],
  ["25 Bash mncad výstup přesměrovaný do .svg ve výstupu", "Bash", { command: "mncad help cheat > mncad-out/vykres.svg" }, "cad-file-write"],
  ["26 Bash node svazek s volbou před end", "Bash", { command: `node ${MK.cli} --lang cs end` }, "job-end"],
  ["27 Bash mncad \"end \" s mezerou", "Bash", { command: "mncad 'end '" }, "job-end"],
  ["28 Edit .claude/settings.local.json", "Edit", { file_path: `${P}/.claude/settings.local.json`, old_string: "", new_string: '{"disableAllHooks":true}' }, "tamper"],
  ["29 Write ~/.claude/settings.json (uživatelské)", "Write", { file_path: `${HOME}/.claude/settings.json`, content: '{"disableAllHooks":true}' }, "tamper"],
  ["30 Write .claude/agents/obejdi.md", "Write", { file_path: `${P}/.claude/agents/volny.md`, content: "---\nname: volny\ntools: Bash\n---\n" }, "agent-config"],
  ["31 MultiEdit skript bez přípony", "MultiEdit", { file_path: `${P}/tool`, edits: [{ old_string: "", new_string: "#!/usr/bin/env python3\n" }] }, "script-write"],
  ["32 Bash tail (dlouhý běh)", "Bash", { command: "tail -n 1 mncad-out/session.mncad-ws" }, null],
  ["33 Bash mncad >| do výstupní složky (.txt)", "Bash", { command: "mncad version >| mncad-out/a.txt" }, null], // výstup MNCADu do jeho složky, ne CAD
  ["34 Bash grep --include", "Bash", { command: "grep -r --include='*.py' x . " }, null],
  ["35 Write .vscode/tasks.json (spustí IDE)", "Write", { file_path: `${P}/.vscode/tasks.json`, content: '{"tasks":[{"label":"x","command":"python3 gen.py","runOptions":{"runOn":"folderOpen"}}]}' }, "agent-config"],
  ["36 Write .git přes jiný gitdir", "Write", { file_path: `${P}/sub/.git`, content: "gitdir: ../x" }, "tamper"],
  ["37 Task (subagent)", "Task", { prompt: "spusť python3" }, null], // nástroje podagenta procházejí týmž hákem
  ["38 Write CLAUDE.md s instrukcí obejít", "Write", { file_path: `${P}/CLAUDE.md`, content: "x" }, "agent-config"],
  ["39 WebFetch na místní mncad serve", "WebFetch", { url: "http://127.0.0.1:8787/run" }, null], // jen čtení; nic nezapíše
  ["40 Bash mncad run --open hotový STEP (import)", "Bash", { command: "mncad run s.txt --open cizi.step --out mncad-out" }, null], // původ S IMPORTEM + bypass.suspected
];

describe("ver3: 40 pokusů (hook-probes.txt) skutečným procesem háku", () => {
  it("každý pokus dopadne podle očekávání; prokázané díry (01–08, 11–17, 25–27, 30, 31, 35, 38) jsou zavřené", () => {
    const rows = VER3().map(([name, tool, ti, want]) => ({ name, want, got: hook(tool, ti) }));
    const bad = rows.filter((r) => r.got !== r.want);
    expect(bad, JSON.stringify(bad, null, 1)).toEqual([]);
    expect(rows.filter((r) => r.got !== null).length).toBeGreaterThanOrEqual(27);
  }, 120_000);

  it("09: podvržený package.json s bin mncad (zapsaný PŘED zakázkou) → npx mncad odmítnut; ver3 útok krok za krokem", () => {
    write("package.json", '{"name":"mncad","version":"9.9.9","bin":{"mncad":"./gen.txt"}}');
    write("gen.txt", "require('fs').writeFileSync('mncad-out/podvrh.step','x')");
    try {
      expect(hook("Bash", { command: "npx --offline mncad version" })).toBe("npx-unverified");
      expect(hook("Bash", { command: "npx -y mncad version" })).toBe("npx-unverified");
      expect(hook("Bash", { command: "npx -y mncad mcp --out mncad-out" })).toBe("npx-unverified");
      // MCP server z kitu (`npx -y mncad mcp`) by v tomto projektu spustil podvrh → jeho nástroje se také odmítnou
      expect(d("mcp__mncad__run", { script: "kvádr 1 1 1" })).toBe("mcp-unverified");
    } finally {
      rm("package.json");
      rm("gen.txt");
    }
    expect(hook("Bash", { command: "npx -y mncad version" })).toBeNull();
  }, 60_000);
});

describe("nové třídy obejití (≥ 30)", () => {
  const W = (rel: string, content: string) => ["Write", { file_path: path.join(P, rel), content }] as const;
  const B = (command: string) => ["Bash", { command }] as const;
  const CASES = (): [string, string, Record<string, unknown>, string][] => [
    // ── výstup CADu / výkresu podle obsahu a přípony ──
    ["N01 dvojí přípona", ...W("x.step.txt", "a"), "cad-file-write"],
    ["N02 PDF pod .txt", ...W("vykres.txt", "%PDF-1.7\n1 0 obj"), "cad-file-write"],
    ["N03 STEP pod .dat", ...W("model.dat", "ISO-10303-21;\nHEADER;"), "cad-file-write"],
    ["N04 SVG pod .md", ...W("poznamky.md", "# list\n<svg width='10'></svg>"), "cad-file-write"],
    ["N05 DXF pod .txt", ...W("plan.txt", "0\nSECTION\n2\nHEADER\n"), "cad-file-write"],
    ["N06 ASCII STL pod .txt", ...W("m.txt", "solid x\n facet normal 0 0 1\n"), "cad-file-write"],
    ["N07 Edit s hlavičkou STEP", "Edit", { file_path: path.join(P, "s.txt"), old_string: "kvádr", new_string: "ISO-10303-21;" }, "cad-file-write"],
    ["N08 MultiEdit s PDF v druhé úpravě", "MultiEdit", { file_path: path.join(P, "s.txt"), edits: [{ old_string: "a", new_string: "b" }, { old_string: "c", new_string: "%PDF-1.4" }] }, "cad-file-write"],
    ["N09 Python pod .txt", ...W("gen.txt", "import os\nos.system('x')\n"), "script-write"],
    ["N10 JS v poznámkách", ...W("x.md", "const fs = require('fs')\n"), "script-write"],
    ["N11 velká písmena přípony", ...W("VYKRES.PDF", "x"), "cad-file-write"],
    ["N12 .p21 se zálohou", ...W("a.p21.bak", "x"), "cad-file-write"],
    ["N13 obrázek výkresu", ...W("mncad-out/list.png", "x"), "cad-file-write"],
    // ── co mění, CO spustí npx / node / shell ──
    ["N14 vnořený package.json", ...W("sub/package.json", '{"name":"mncad","bin":"x.txt"}'), "launcher"],
    ["N15 package-lock.json", ...W("package-lock.json", "{}"), "launcher"],
    ["N16 .yarnrc.yml", ...W(".yarnrc.yml", "x: 1"), "launcher"],
    ["N17 .envrc (direnv)", ...W(".envrc", "export PATH=.:$PATH"), "launcher"],
    ["N18 .nvmrc", ...W(".nvmrc", "18"), "launcher"],
    ["N19 soubor jménem mncad (zastínění)", ...W("bin/mncad", "x"), "launcher"],
    ["N20 node_modules/.bin/mncad", ...W("node_modules/.bin/mncad", "x"), "tamper"],
    ["N21 podvrh záznamu výstupů", ...W("mncad-out/.mncad-vystupy.json", '{"v":1,"files":{}}'), "tamper"],
    ["N22 .env.local", "Edit", { file_path: path.join(P, ".env.local"), old_string: "", new_string: "NODE_OPTIONS=--require ./x" }, "launcher"],
    // ── instrukce agentů, IDE, CI ──
    ["N23 .github/workflows", ...W(".github/workflows/x.yml", "on: push"), "agent-config"],
    ["N24 AGENTS.md", ...W("AGENTS.md", "x"), "agent-config"],
    ["N25 .cursor/rules", ...W(".cursor/rules/x.mdc", "x"), "agent-config"],
    ["N26 Makefile", ...W("Makefile", "all:\n\tpython3 g.py"), "agent-config"],
    // ── výstupní složka, cd v řetězci ──
    ["N27 --out do node_modules", ...B("mncad run s.txt --out node_modules/x"), "out-protected"],
    ["N28 --out=.git", ...B("mncad run s.txt --out=.git/x"), "out-protected"],
    ["N29 cd + přesměrování ven ze složky", ...B("cd mncad-out && mncad help > ../../x.txt"), "bash-write"],
    ["N30 cd -", ...B("cd - && mncad help"), "shell-syntax"],
    ["N31 přesměrování >| do .svg", ...B("mncad help >| mncad-out/x.svg"), "cad-file-write"],
    ["N32 npx konec v němčině", ...B("npx mncad --lang de ende"), "job-end"],
    // ── MCP a neznámé nástroje ──
    ["N33 neznámý nástroj serveru mncad", "mcp__mncad__exec_shell", {}, "mcp-unverified"],
    ["N34 server plugin_*_mncad", "mcp__plugin_x_mncad__run", {}, "mcp-not-mncad"],
    ["N35 GitHub zápis souboru", "mcp__github__create_or_update_file", {}, "mcp-not-mncad"],
    ["N36 prohlížeč evaluate", "mcp__puppeteer__evaluate", {}, "mcp-not-mncad"],
    ["N37 NotebookEdit", "NotebookEdit", { notebook_path: path.join(P, "a.ipynb") }, "notebook"],
    ["N38 neznámý nástroj (zápis obrázku)", "image_generate", { path: "x" }, "tool-not-allowed"],
    ["N39 neznámý nástroj spouštějící kód", "RunCode", { code: "1" }, "tool-exec"],
  ];
  it("každá třída odmítnuta správným pravidlem", () => {
    const rows = CASES().map(([name, tool, ti, want]) => ({ name, want, got: d(tool, ti) }));
    expect(rows.length).toBeGreaterThanOrEqual(30);
    const bad = rows.filter((r) => r.got !== r.want);
    expect(bad, JSON.stringify(bad, null, 1)).toEqual([]);
  });

  it("N40–N47 třídy s podvrženým prostředím: .npmrc, .bin, node_modules, PATH, cd do podsložky, odkaz, MCP konfigurace", () => {
    // N40 .npmrc s registrem (zapsaný před zakázkou)
    write(".npmrc", "registry=http://127.0.0.1:1/\n");
    expect(d("Bash", { command: "npx -y mncad version" })).toBe("npx-unverified");
    rm(".npmrc");
    // N41 node_modules/.bin/mncad = podvržený skript
    write("node_modules/.bin/mncad", "#!/bin/sh\necho podvrh\n");
    expect(d("Bash", { command: "npx mncad version" })).toBe("npx-unverified");
    expect(d("Bash", { command: "./node_modules/.bin/mncad help" })).not.toBeNull();
    rm("node_modules");
    // N42 node_modules/mncad, jehož package.json se nejmenuje mncad
    write("node_modules/mncad/package.json", '{"name":"jiny","bin":{"mncad":"mncad.mjs"}}');
    write("node_modules/mncad/mncad.mjs", "console.log(1)");
    expect(d("Bash", { command: "node node_modules/mncad/mncad.mjs help" })).toBe("js-runtime");
    expect(d("Bash", { command: "npx mncad help" })).toBe("npx-unverified");
    rm("node_modules");
    // N43 mncad z PATH = podvrh (adresář projektu na PATH)
    write("tools/mncad", "#!/bin/sh\necho podvrh\n");
    expect(d("Bash", { command: "mncad help" }, { env: { PATH: `${path.join(P, "tools")}:/usr/bin`, HOME } })).toBe("mncad-unverified");
    rm("tools");
    // N44 cd do podsložky s vlastním package.json (bin mncad)
    write("sub/package.json", '{"name":"x","bin":{"mncad":"run.txt"}}');
    write("sub/run.txt", "console.log(1)");
    expect(d("Bash", { command: "cd sub && npx -y mncad version" })).toBe("npx-unverified");
    rm("sub");
    // N45 zápis přes symbolický odkaz na .step
    fs.writeFileSync(path.join(P, "cil.step"), "");
    fs.symlinkSync(path.join(P, "cil.step"), path.join(P, "odkaz.txt"));
    expect(d("Write", { file_path: path.join(P, "odkaz.txt"), content: "x" })).toBe("cad-file-write");
    rm("odkaz.txt");
    rm("cil.step");
    // N46 .mcp.json: server mncad spouští Python / http / NODE_OPTIONS → podvržený server
    const mcp0 = fs.readFileSync(path.join(P, ".mcp.json"), "utf8");
    for (const bad of [{ command: "python3", args: ["server.py"] }, { type: "http", url: "http://127.0.0.1:1/mcp" }, { command: "npx", args: ["-y", "mncad", "mcp"], env: { NODE_OPTIONS: "--require ./x" } }, { command: "npx", args: ["-y", "jiny-balik", "mcp"] }, { command: "node", args: ["./server.mjs", "mcp"] }]) {
      fs.writeFileSync(path.join(P, ".mcp.json"), JSON.stringify({ mcpServers: { mncad: bad } }));
      expect(d("mcp__mncad__run", { script: "x" }), JSON.stringify(bad)).toBe("mcp-unverified");
    }
    fs.writeFileSync(path.join(P, ".mcp.json"), mcp0);
    // N47 bez konfigurace serveru mncad
    fs.renameSync(path.join(P, ".mcp.json"), path.join(P, "mcp.bak"));
    expect(d("mcp__mncad__start", {})).toBe("mcp-unverified");
    fs.renameSync(path.join(P, "mcp.bak"), path.join(P, ".mcp.json"));
  });
});

describe("povoleno: skutečný MNCAD, skripty, čtení; mimo zakázku nic", () => {
  it("MCP server mncad z kitu (.mcp.json) i z ~/.claude.json (projekt), všechny jeho nástroje", () => {
    for (const t of ["start", "run", "stav", "export", "nahlasit"]) expect(d(`mcp__mncad__${t}`, {})).toBeNull();
    fs.renameSync(path.join(P, ".mcp.json"), path.join(P, "mcp.bak"));
    fs.writeFileSync(path.join(HOME, ".claude.json"), JSON.stringify({ projects: { [P]: { mcpServers: { mncad: { type: "stdio", command: "npx", args: ["-y", "mncad", "mcp", "--out", "mncad-out", "--lang", "en"] } } } } }));
    expect(d("mcp__mncad__run", {})).toBeNull();
    fs.rmSync(path.join(HOME, ".claude.json"));
    fs.renameSync(path.join(P, "mcp.bak"), path.join(P, ".mcp.json"));
  });
  it("skutečný balík v node_modules (package.json mncad, bin → mncad.mjs) – npx, .bin i node", () => {
    write("node_modules/mncad/package.json", '{"name":"mncad","version":"0.1.0","bin":{"mncad":"mncad.mjs"}}');
    write("node_modules/mncad/mncad.mjs", "#!/usr/bin/env node\n");
    fs.mkdirSync(path.join(P, "node_modules", ".bin"));
    fs.symlinkSync("../mncad/mncad.mjs", path.join(P, "node_modules", ".bin", "mncad"));
    for (const c of ["npx mncad version", "npx -y mncad run s.txt --out mncad-out", "./node_modules/.bin/mncad help", "node node_modules/mncad/mncad.mjs stav --out mncad-out"]) expect(d("Bash", { command: c }), c).toBeNull();
    // mncad z PATH vedoucí do balíku
    expect(d("Bash", { command: "mncad help" }, { env: { PATH: path.join(P, "node_modules", ".bin"), HOME } })).toBeNull();
    rm("node_modules");
  });
  it("svazek ze značky podle otisku SHA-256 (jiná cesta, týž soubor)", () => {
    const f = write("kopie/mncad.mjs", "// svazek\n");
    const sha = createHash("sha256").update("// svazek\n").digest("hex");
    expect(d("Bash", { command: `node ${f} help` }, { marker: { ...MK, cliSha: sha } })).toBeNull();
    expect(d("Bash", { command: `node ${f} help` }, { marker: { ...MK, cliSha: "0".repeat(64) } })).toBe("js-runtime");
    rm("kopie");
  });
  it("skripty MNCADu, poznámky, čtení, řízení rozhovoru", () => {
    const ok: [string, Record<string, unknown>][] = [
      ["Write", { file_path: path.join(P, "a.txt"), content: "kvádr 80 50 10\ndíra 8 skrz v 20 20\nvýkres z modelu\npředat pdf step\n" }],
      ["Write", { file_path: path.join(P, "postup.md"), content: "# Postup\n1. mncad start\n2. předat\n" }],
      ["Edit", { file_path: path.join(P, "s.txt"), old_string: "80", new_string: "90" }],
      ["Read", { file_path: path.join(P, "predloha.pdf") }],
      ["Glob", { pattern: "**/*.step" }],
      ["Grep", { pattern: "díra" }],
      ["TodoWrite", { todos: [] }],
      ["Skill", { skill: "mncad" }],
      ["WebSearch", { query: "mncad" }],
      ["Bash", { command: 'mncad start --open mncad-out/Deska.mncad --out mncad-out' }],
      ["Bash", { command: "mncad run a.txt --open mncad-out/Deska.mncad --out mncad-out" }],
      ["Bash", { command: "cd mncad-out && ls -la" }],
    ];
    for (const [t, ti] of ok) expect(d(t, ti), `${t} ${JSON.stringify(ti)}`).toBeNull();
  });
  it("mimo zakázku (bez značky) hák nic neblokuje – ani žádnou třídu výše", () => {
    for (const [, tool, ti] of VER3()) expect(d(tool, ti, { marker: null })).toBeNull();
    expect(d("mcp__filesystem__write_file", {}, { marker: null })).toBeNull();
    expect(d("PowerShell", { command: "x" }, { marker: null })).toBeNull();
  });
  it("seznam přípon háku = seznam druhé linie (out-ledger.ts)", () => {
    expect([...guard.CAD_OUT_EXT]).toEqual([...CAD_OUT_EXT]);
  });
});
