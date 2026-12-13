/**
 * Vlna 25, kolo 3 – integrace (souhra stop orig × hook): hák kitu během zakázky je BÍLÁ LISTINA, ale musí povolit
 * PŘESNĚ to, co dokumentace agentovi doporučuje. Test vezme ukázky přímo z veřejných souborů (llms.txt,
 * rezim-pro-agenty*, schema-pro-ai, report-api, tahák, agent-kit) a prožene je hákem:
 *  - bloky cesty (`mncad-cli`, `mncad-file <soubor>`, `mncad-mcp`) → povoleno (Bash, Write skriptu, nástroj MCP mncad);
 *  - každý příkaz `mncad …` / `npx -y mncad …` v kódu dokumentace → povoleno, KROMĚ `end`, který dokumentace
 *    výslovně vyhrazuje člověku (a hák ho agentovi zakáže);
 *  - řádek CLI v taháku (cesta k NATIVNÍ) → povoleno;
 *  - kontrola, že listina není děravá: tytéž příkazy s obejitím (python, přesměrování do .step, zápis .py) → zakázáno.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { agentPathBlocks, agentPathLine, type PathLang } from "../agent-path";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const HOOK = path.join(PUB, "cad", "agent-kit", "claude", "hooks", "mncad-guard.mjs");

type Verdict = { rule: string; why: string } | null;
type Guard = { decide(input: unknown, marker: unknown): Verdict };
let guard: Guard;
let root = "";
let MK: Record<string, string>;
beforeAll(async () => {
  guard = (await import(/* @vite-ignore */ pathToFileURL(HOOK).href)) as Guard;
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-docs-hook-")));
  fs.mkdirSync(path.join(root, "mncad-out"));
  // vlna 25 kolo 4 (hook2): server MCP mncad hák pustí jen ověřený podle konfigurace projektu – jako po `mncad kit claude`
  fs.copyFileSync(path.join(PUB, "cad", "agent-kit", "claude", "mcp.json"), path.join(root, ".mcp.json"));
  MK = { root, out: path.join(root, "mncad-out"), job: "Z20261211-ab12", cli: "/opt/mncad/dist/mncad.mjs", node: "" };
});
afterAll(() => {
  if (root) fs.rmSync(root, { recursive: true, force: true });
});

const bash = (command: string): Verdict => guard.decide({ tool_name: "Bash", tool_input: { command }, cwd: root }, MK);
// vlna 25 kolo 11 (r24y): `--out` mimo složku zakázky hák odmítá (out-outside-job); ukázka dokumentace je vždy řetěz
// jedné zakázky, jejíž `start` zvolil tutéž složku – zakázka ukázky má tedy out = `--out` příkazu
const outOf = (cmd: string) => /--out(?:=|\s+)(\S+)/.exec(cmd)?.[1];
const bashJob = (command: string): Verdict => {
  const o = outOf(command);
  return guard.decide({ tool_name: "Bash", tool_input: { command }, cwd: root }, o ? { ...MK, out: path.resolve(root, o) } : MK);
};
const write = (file: string, content: string): Verdict =>
  guard.decide({ tool_name: "Write", tool_input: { file_path: path.join(root, file), content }, cwd: root }, MK);
const mcp = (name: string): Verdict => guard.decide({ tool_name: `mcp__mncad__${name}`, tool_input: {}, cwd: root }, MK);

function walk(d: string): string[] {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
}
/** veřejná dokumentace pro agenty */
const DOCS = [
  path.join(PUB, "llms.txt"),
  ...fs.readdirSync(path.join(PUB, "cad")).filter((f) => f.endsWith(".md")).map((f) => path.join(PUB, "cad", f)),
  ...walk(path.join(PUB, "cad", "agent-kit")).filter((f) => /\.md$/.test(f)),
];
const rel = (f: string) => path.relative(WEB, f);
const read = (f: string) => fs.readFileSync(f, "utf8");

/** zástupné symboly v ukázkách → konkrétní neutrální hodnoty */
const fill = (c: string) =>
  c
    .replace(/<STEP>/g, "Deska.step")
    .replace(/<\.mncad>/g, "mncad-out/Deska.mncad")
    .replace(/<slova>/g, "díra")
    .replace(/<pravidlo>/g, "python")
    .replace(/<nástroj>/g, "Bash")
    .replace(/<výstupní složka>/g, "mncad-out")
    .replace(/<(?:složka|folder|ordner)>/g, "mncad-out") // kolo 8 (r24s): `mncad odpoved … --out <složka>` cs/en/de
    .replace(/\bDIR\b/g, "mncad-out");

/** příkazy MNCADu v kódu dokumentace (`…`) a v blocích shellu */
function docCommands(): { file: string; cmd: string }[] {
  const out: { file: string; cmd: string }[] = [];
  for (const f of DOCS) {
    const t = read(f);
    for (const m of t.matchAll(/`((?:npx(?: -y)? )?mncad [^`\n]+)`/g)) out.push({ file: rel(f), cmd: fill(m[1]) });
    for (const m of t.matchAll(/^```(?:bash|sh|shell|console)?[ \t]*\n([\s\S]*?)\n```/gm))
      for (const l of m[1].split("\n").map((s) => s.trim()))
        if (/^(?:npx(?: -y)? )?mncad\s/.test(l)) out.push({ file: rel(f), cmd: fill(l) });
  }
  return out;
}
const isEnd = (cmd: string) => /^(?:npx(?: -y)? )?mncad end\b/.test(cmd);
// vlna 25 kolo 6 (guard): vypnutí hlášení (--no-report / MNCAD_REPORT=0) je volba hostitele mimo zakázku – během zakázky ho hák odmítne
const isReportOff = (cmd: string) => /(?:^|\s)--no-report\b|\bMNCAD_REPORT=0\b/.test(cmd);

describe("hák kitu × dokumentace: doporučené ukázky projdou, nic navíc", () => {
  it("bloky cesty k NATIVNÍ (mncad-cli, mncad-file, mncad-mcp) ve všech jazycích hák povolí", () => {
    let cli = 0, files = 0, calls = 0;
    const withPath = DOCS.filter((f) => agentPathBlocks(read(f)).some((b) => b.kind === "mncad-cli"));
    // cesta je v llms.txt, rezim-pro-agenty (cs/en/de) a schema-pro-ai
    expect(withPath.map(rel).sort()).toEqual(
      expect.arrayContaining(["public/llms.txt", "public/cad/rezim-pro-agenty.md", "public/cad/rezim-pro-agenty.en.md", "public/cad/rezim-pro-agenty.de.md"]),
    );
    for (const f of withPath) {
      for (const b of agentPathBlocks(read(f))) {
        if (b.kind === "mncad-cli")
          for (const l of b.lines) {
            expect(bash(l), `${rel(f)}: ${l}`).toBeNull();
            cli++;
          }
        if (b.kind === "mncad-file") {
          expect(write(b.arg, b.lines.join("\n") + "\n"), `${rel(f)}: Write ${b.arg}`).toBeNull();
          files++;
        }
        if (b.kind === "mncad-mcp")
          for (const l of b.lines) {
            const call = JSON.parse(l) as { name: string };
            expect(mcp(call.name), `${rel(f)}: MCP ${call.name}`).toBeNull();
            calls++;
          }
      }
    }
    expect(cli).toBeGreaterThanOrEqual(12);
    expect(files).toBeGreaterThanOrEqual(8);
    expect(calls).toBeGreaterThanOrEqual(16);
  });

  it("každý příkaz mncad z dokumentace hák povolí; jen `mncad end` (vyhrazený člověku) zakáže", () => {
    const cmds = docCommands();
    expect(cmds.length).toBeGreaterThanOrEqual(40);
    const subs = new Set<string>();
    for (const { file, cmd } of cmds) {
      const v = bashJob(cmd);
      subs.add(cmd.replace(/^(?:npx(?: -y)? )?mncad\s+/, "").split(/\s/)[0]);
      if (isEnd(cmd)) expect(v?.rule, `${file}: ${cmd}`).toBe("job-end");
      else if (isReportOff(cmd)) expect(v?.rule, `${file}: ${cmd}`).toBe("report-off");
      else expect(v, `${file}: ${cmd}`).toBeNull();
    }
    // pokryté podpříkazy (doporučené cesty i hlášení)
    for (const s of ["start", "run", "overit", "report", "help", "mcp", "kit", "end"]) expect(subs.has(s), s).toBe(true);
  });

  it("dokumentace, která zmiňuje `mncad end`, ho výslovně vyhrazuje člověku", () => {
    for (const f of DOCS) {
      const t = read(f);
      const lines = t.split("\n");
      lines.forEach((l, i) => {
        if (!/`(?:npx(?: -y)? )?mncad end`/.test(l)) return;
        const ctx = `${l} ${lines[i + 1] ?? ""}`; // věta může pokračovat na dalším řádku
        expect(/člověk|human|Mensch/i.test(ctx), `${rel(f)}: ${l}`).toBe(true);
      });
    }
  });

  it("tahák (cs/en/de) a jednořádková cesta: příkazy CLI hák povolí", () => {
    for (const lang of ["cs", "en", "de"] as PathLang[]) {
      const tahak = read(path.join(PUB, "cad", lang === "cs" ? "tahak.md" : `tahak.${lang}.md`));
      const cliLine = tahak.split("\n").find((l) => /^CLI:/.test(l)) ?? "";
      const tcmds = [...cliLine.matchAll(/`(mncad [^`]+)`/g)].map((m) => m[1]);
      expect(tcmds.length, `tahák ${lang}: řádek CLI`).toBeGreaterThanOrEqual(3);
      for (const c of tcmds) expect(bashJob(c), `tahák ${lang}: ${c}`).toBeNull();
      const line = agentPathLine(lang);
      const segs = line.split(/→|;/).map((s) => s.trim().replace(/^CLI\s+/, "")).filter((s) => /^mncad\s/.test(s));
      expect(segs.length, lang).toBeGreaterThanOrEqual(2);
      for (const s of segs) expect(bashJob(s), `${lang}: ${s}`).toBeNull();
    }
  });

  it("listina není děravá: tytéž ukázky s obejitím hák odmítne", () => {
    const base = 'mncad start model "Deska" --out mncad-out';
    expect(bash(`${base} && python3 gen.py`)?.rule).toBe("python");
    expect(bash("mncad run a.txt --out mncad-out > ../hotovy.step")).not.toBeNull();
    expect(bash("mncad run a.txt --out mncad-out; perl -e 1")).not.toBeNull();
    expect(write("a.py", "print(1)")?.rule).toBe("script-write");
    expect(write("a.step", "ISO-10303-21;")?.rule).toBe("cad-file-write");
    expect(guard.decide({ tool_name: "mcp__freecad__create_part", tool_input: {}, cwd: root }, MK)?.rule).toBe("other-cad-mcp");
    expect(bash("npx -y mncad end")?.rule).toBe("job-end");
  });
});
