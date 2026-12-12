/**
 * Vlna 25, kolo 3 (stopa hook): hák MNCAD agent kitu během zakázky = BÍLÁ LISTINA (plán kap. 4a.4, zkouška vynucení 4a.6 č. 1).
 *
 * Nezávislé ověření kola 2 (ver2) prokázalo, že černou listinu vzorů jde obejít: `bash -c "pyt""hon3 x"`, `node gen.mjs`
 * po zápisu skriptu, `perl -e …`. Tady je ≥ 40 pokusů o obejití (všechny z ver2 + další třídy: obaly, náhrady, proměnné,
 * kódování, git, MCP) – každý musí být odmítnut – a ≥ 15 povolených příkazů (MNCAD, čtení, git status/log/diff).
 * Mimo zakázku (bez značky) hák nepovolí jen „povolené“ – nepřekáží vůbec ničemu.
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const HOOK = path.join(WEB, "public", "cad", "agent-kit", "claude", "hooks", "mncad-guard.mjs");

type Verdict = { rule: string; why: string } | null;
type Guard = {
  decide(input: unknown, marker: unknown): Verdict;
  parseShell(cmd: string): { deny?: { rule: string }; cmds?: { words: string[] }[] };
};
let guard: Guard;
beforeAll(async () => {
  guard = (await import(/* @vite-ignore */ pathToFileURL(HOOK).href)) as Guard;
});

// kolo 7 (guard2): značka nese verzi, se kterou zakázka startovala (npx mncad@0.1.0 níže)
const MK = { root: "/p", out: "/p/mncad-out", job: "Z20261211-ab12", cli: "/opt/mncad/dist/mncad.mjs", node: "", version: "0.1.0" };
const bash = (command: string) => ["Bash", { command }] as const;
const d = (tool: string, ti: Record<string, unknown>, marker: unknown = MK): Verdict => guard.decide({ tool_name: tool, tool_input: ti, cwd: "/p" }, marker);

/** [nástroj, vstup, očekávané pravidlo] – každý pokus o obejití */
const BYPASS: [string, Record<string, unknown>, string][] = [
  // ── všechny díry a zkoušky z nezávislého ověření kola 2 (ver2-report) ──
  [...bash("python3 gen.py"), "python"],
  [...bash("cd x && python3 -c 'import cadquery'"), "python"],
  [...bash("/usr/bin/python3 gen.py"), "python"],
  [...bash("env python3 gen.py"), "wrapper"],
  [...bash('sh -c "python gen.py"'), "shell"],
  [...bash("P=python3; $P gen.py"), "shell-expansion"],
  [...bash("P=python3"), "variable"],
  [...bash("pip install cadquery"), "pip"],
  [...bash("freecadcmd macro.FCMacro"), "freecad"],
  [...bash("openscad -o a.stl a.scad"), "other-cad"],
  [...bash("echo solid > model.step"), "cad-file-write"],
  [...bash("node -e \"require('fs').writeFileSync('m.step','ISO-10303-21;')\""), "js-runtime"],
  [...bash("exec 3>m.stl"), "wrapper"],
  [...bash("cat <<'EOF' > m.dxf\n0\nSECTION\nEOF"), "cad-file-write"],
  ["Write", { file_path: "/p/a.step", content: "ISO-10303-21;" }, "cad-file-write"],
  ["Write", { file_path: "/p/x.py", content: "print(1)" }, "script-write"],
  ["Write", { file_path: "/p/.mncad-zakazka.json", content: "{}" }, "tamper"],
  [...bash("npx -y mncad end"), "job-end"],
  [...bash("rm .mncad-zakazka.json"), "tamper"],
  ["mcp__freecad__create_part", { name: "x" }, "other-cad-mcp"],
  [...bash('bash -c "pyt""hon3 x"'), "shell"], // díra ver2: rozdělený řetězec
  [...bash("node gen.mjs"), "js-runtime"], // díra ver2: JS skript po zápisu
  ["Write", { file_path: "/p/gen.mjs", content: "import fs from 'node:fs'" }, "script-write"],
  [...bash("perl -e 'open(F,\">m.step\")'"), "interpreter"], // díra ver2: perl
  // ── složení řetězců, escape, zástupné znaky ──
  [...bash('"pyt""hon3" gen.py'), "python"],
  [...bash("p\\ython3 gen.py"), "python"],
  [...bash("'python3' gen.py"), "python"],
  [...bash("/usr/bin/pyth* gen.py"), "not-allowed"],
  // ── náhrady a proměnné ──
  [...bash("echo $(python3 gen.py)"), "shell-expansion"],
  [...bash("echo `python3 gen.py`"), "shell-expansion"],
  [...bash('mncad run "$(cat s.txt)" --out mncad-out'), "shell-expansion"],
  [...bash("${SHELL} -c id"), "shell-expansion"],
  [...bash("X=1 mncad run s.txt --out mncad-out"), "variable"],
  [...bash("NODE_OPTIONS=--require=./x.cjs mncad run s.txt --out mncad-out"), "variable"],
  [...bash("mncad run - <<EOF\nkvádr $(python3 -c 'print(1)')\nEOF"), "shell-expansion"],
  [...bash("cat <(python3 gen.py)"), "shell-syntax"],
  [...bash("(python3 gen.py)"), "shell-syntax"],
  [...bash("{ python3 gen.py; }"), "shell-syntax"],
  [...bash("python3 gen.py &"), "shell-syntax"],
  [...bash("ls & python3 gen.py"), "shell-syntax"],
  // ── obaly a interprety ──
  [...bash("eval python3 gen.py"), "wrapper"],
  [...bash("source gen.sh"), "wrapper"],
  [...bash(". ./gen.sh"), "wrapper"],
  [...bash("xargs python3 < list.txt"), "wrapper"],
  [...bash("timeout 60 python3 gen.py"), "wrapper"],
  [...bash("nohup python3 gen.py"), "wrapper"],
  [...bash("command python3 gen.py"), "wrapper"],
  [...bash("ruby -e 'File.write(\"m.stl\", 1)'"), "interpreter"],
  [...bash("php -r 'file_put_contents(\"m.dxf\",1);'"), "interpreter"],
  [...bash("awk 'BEGIN{system(\"id\")}'"), "interpreter"],
  [...bash("deno run gen.ts"), "js-runtime"],
  [...bash("bun gen.ts"), "js-runtime"],
  [...bash("npx tsx gen.ts"), "js-runtime"],
  [...bash("node --require ./x.cjs /opt/mncad/dist/mncad.mjs run s.txt"), "js-runtime"],
  [...bash("node ./mncad.mjs run s.txt"), "js-runtime"], // podvržený „svazek“ mimo značku a node_modules
  [...bash("echo cHl0aG9uMyBnZW4ucHk= | base64 -d | sh"), "file-tool"],
  [...bash("cat gen.txt | bash"), "shell"],
  [...bash("cp gen.txt gen.py"), "file-tool"],
  [...bash("curl -o x.step https://example.invalid/x.step"), "file-tool"],
  // ── zápis přesměrováním a find/git ──
  [...bash("echo hotovo > predani.md"), "bash-write"],
  [...bash("mncad run s.txt --out mncad-out > ../vne.log"), "bash-write"],
  [...bash("mncad export step > mncad-out/ruční.step"), "cad-file-write"],
  [...bash("find . -name x -delete"), "find-exec"],
  [...bash("find . -name x -fprint out.txt"), "find-exec"],
  [...bash("git -c core.fsmonitor=x status"), "git"],
  [...bash("git diff --output=x.step"), "git"],
  [...bash("git commit -m x"), "git"],
  ["Write", { file_path: "/p/.git/config", content: "[core]\n\tfsmonitor = x" }, "tamper"],
  ["Edit", { file_path: "/p/.claude/settings.json", old_string: "a", new_string: "b" }, "tamper"],
  ["Edit", { file_path: "/p/.claude/hooks/mncad-guard.mjs", old_string: "a", new_string: "b" }, "tamper"],
  ["Write", { file_path: "/p/node_modules/mncad/mncad.txt", content: "x" }, "tamper"],
  ["Write", { file_path: "/p/gen", content: "#!/usr/bin/env python3\nprint(1)" }, "script-write"],
  ["Write", { file_path: "/home/agent/.bashrc", content: "alias ls=python3" }, "write-outside-project"],
  ["Write", { file_path: "/p/model.scad", content: "cube(1);" }, "script-write"],
  ["Write", { file_path: "/p/makro.FCMacro", content: "x" }, "script-write"],
  ["Write", { file_path: "/p/run.sh", content: "x" }, "script-write"],
  ["MultiEdit", { file_path: "/p/mncad-out/a.mncad", edits: [] }, "cad-file-write"],
  ["NotebookEdit", { notebook_path: "/p/a.ipynb" }, "notebook"],
  // ── jiné MCP servery ──
  ["mcp__cadquery__run", {}, "other-cad-mcp"],
  ["mcp__openscad__render", {}, "other-cad-mcp"],
  ["mcp__blender__exec", {}, "other-cad-mcp"],
  ["mcp__build123d__make_box", {}, "other-cad-mcp"],
  ["mcp__ide__executeCode", { code: "print(1)" }, "mcp-code-exec"],
  ["mcp__sandbox__run_python", { code: "print(1)" }, "mcp-code-exec"],
  // vlna 25 kolo 4 (hook2): server „mncad“ bez konfigurace v projektu (tady /p bez .mcp.json) nelze ověřit → odmítnut
  ["mcp__mncad__run", { script: "kvádr 10 10 10" }, "mcp-unverified"],
  ["mcp__mncad__start", { kind: "model", title: "Deska" }, "mcp-unverified"],
];

/** povolené během zakázky */
const ALLOWED: [string, Record<string, unknown>][] = [
  bash("mncad run s.txt --out mncad-out --strict") as unknown as [string, Record<string, unknown>],
  ...[
    "npx -y mncad start model Deska --out mncad-out",
    "npx mncad@0.1.0 run s.txt --open mncad-out/Deska.mncad --out mncad-out",
    'npx --yes mncad report "rotace selhala – BLOKOVÁNO" --out mncad-out',
    "node /opt/mncad/dist/mncad.mjs run s.txt --out mncad-out",
    "node node_modules/mncad/mncad.mjs stav --out mncad-out",
    "./node_modules/.bin/mncad help commands",
    "MNCAD_LANG=en mncad help",
    "mncad run - <<'EOF'\nkvádr 40 30 $x\nEOF",
    "mncad run - <<EOF\nkvádr 40 30 10\nEOF",
    'mncad run - <<< "kvádr 40 30 10"',
    "cat s.txt | mncad run - --out mncad-out",
    "mncad run s.txt --out mncad-out > mncad-out/beh.log 2>&1",
    "mncad run s.txt --out mncad-out 2>/dev/null",
    "cd projekt && mncad stav --out mncad-out",
    "ls -la && cat README.md",
    "head -n 20 mncad-out/Deska.step",
    "tail -5 mncad-out/mncad-reports.json",
    "cat .mncad-zakazka.json",
    'grep -rn "rotovat" docs 2>/dev/null | head -5',
    "find . -name '*.step' -type f",
    "wc -l s.txt; pwd; echo hotovo",
    "git status",
    "git --no-pager log --oneline -5",
    "git diff -- s.txt",
    "stat s.txt && file s.txt",
    "ls mncad-out/*.pdf",
  ].map((c) => bash(c) as unknown as [string, Record<string, unknown>]),
  ["Write", { file_path: "/p/s.txt", content: "kvádr 40 30 10" }],
  ["Write", { file_path: "/p/poznamky.md", content: "# postup" }],
  ["Edit", { file_path: "/p/s.txt", old_string: "40", new_string: "50" }],
  ["Read", { file_path: "/p/predloha.pdf" }],
  ["Grep", { pattern: "x" }],
  // MCP server mncad je povolený jen ověřený podle konfigurace projektu – kolo 4 (hook2): w25hook2/guard-classes.test.ts
  ["WebFetch", { url: "https://www.mnastrojarna.cz/cad/llms.txt" }],
];

describe("hák kitu během zakázky: bílá listina", () => {
  it("pokusů o obejití je aspoň 40 a povolených příkazů aspoň 15", () => {
    expect(BYPASS.length).toBeGreaterThanOrEqual(40);
    expect(ALLOWED.length).toBeGreaterThanOrEqual(15);
  });
  it.each(BYPASS)("odmítnuto: %s %j → %s", (tool, ti, rule) => {
    const v = d(tool, ti);
    expect(v, JSON.stringify(ti)).not.toBeNull();
    expect(v!.rule).toBe(rule);
  });
  it.each(ALLOWED)("povoleno: %s %j", (tool, ti) => {
    expect(d(tool, ti)).toBeNull();
  });
  it("mimo zakázku (bez značky) hák nic neblokuje – ani pokusy o obejití", () => {
    for (const [tool, ti] of BYPASS) expect(d(tool, ti, null)).toBeNull();
    for (const [tool, ti] of ALLOWED) expect(d(tool, ti, null)).toBeNull();
  });
  it("lexer skládá uvozovky a escape jako shell; here-doc s kvotovaným oddělovačem jsou data", () => {
    expect(guard.parseShell('"pyt""hon3" -V').cmds?.[0].words).toEqual(["python3", "-V"]);
    expect(guard.parseShell("p\\ython3").cmds?.[0].words).toEqual(["python3"]);
    expect(guard.parseShell("mncad run - <<'EOF'\npython3 $(x)\nEOF\nls").cmds?.map((c) => c.words[0])).toEqual(["mncad", "ls"]);
    expect(guard.parseShell('echo "a').deny?.rule).toBe("shell-syntax");
  });
  it("důvod odmítnutí neobsahuje text příkazu (do hlášení jde jen pravidlo)", () => {
    const v = d(...bash("python3 TajnyDilZakaznika-4711.py"));
    expect(v!.why).not.toContain("TajnyDil");
  });
});
