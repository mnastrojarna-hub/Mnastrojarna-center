/**
 * Vlna 25 kolo 4 – integrace (souhra hook2 × gui × state × ux): doporučená cesta z veřejné dokumentace (llms.txt, cs i en)
 * projde SKUTEČNÝM hákem kitu (proces `.claude/hooks/mncad-guard.mjs` po `mncad kit claude` + `mncad start`, `mncad` na PATH
 * = svazek zakázky) a provedená skutečným svazkem CLI dá NATIVNÍ + HOTOVO (J verified=1 origin=native), `mncad overit`
 * = native. Ověřuje tedy najednou: změnu spouštěče u hook2 (ověřený balík / svazek), řádek `zadání` v cestě (gui, A21),
 * jeden soubor na název mezi běhy (state) a mezikrok zakázky bez STEP/PDF (ux).
 *
 * state × hook2: výstupní složka s ručně podstrčeným STEP pod názvem, který MNCAD sám zapíše (odložení „stará revize“
 * u state) – cizí soubor se nesmí „vyprat“: `předat` = BLOKOVÁNO + bypass.suspected. Čistá složka po dvou bězích
 * (přepsání / stará revize) zůstane bez bypass.suspected.
 * Hlášení vypnutá, žádná síť; syntetická geometrie, neutrální názvy.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { agentPathBlocks } from "../agent-path";

const WEB = path.resolve(__dirname, "../../..");
const PUB = path.join(WEB, "public");
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");
const words = (line: string) => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
const jLine = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";
const handover = (out: string) => /^= L\d+ value "[^"]*" state=(\S+) .* origin=(\S+)$/m.exec(out);

let tmp = "";
let cli = "";
let bin = "";
beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-w25int4-")));
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.cpSync(path.join(PUB, "cad", "agent-kit"), path.join(tmp, "dist", "agent-kit"), { recursive: true }); // jako v balíku npm
  bin = path.join(tmp, "bin");
  fs.mkdirSync(bin);
  fs.symlinkSync(cli, path.join(bin, "mncad")); // `mncad` na PATH = svazek zakázky
}, 180_000);
afterAll(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: WASM, MNCAD_FONTS: FONTS, MNCAD_REPORT: "0", MNCAD_REPORT_URL: "http://127.0.0.1:9/", MNCAD_LANG: "cs", HOME: tmp };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR"]) delete e[k];
  return e;
};
const run = (cwd: string, args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd, env: env(), encoding: "utf8", timeout: 300_000 });
/** skutečný proces háku z projektu; null = povoleno, jinak pravidlo odmítnutí */
const hook = (P: string, tool: string, input: Record<string, unknown>): string | null => {
  const r = spawnSync(process.execPath, [path.join(P, ".claude", "hooks", "mncad-guard.mjs")], {
    input: JSON.stringify({ tool_name: tool, tool_input: input, cwd: P }),
    env: { PATH: `${bin}${path.delimiter}${process.env.PATH}`, HOME: tmp, CLAUDE_PROJECT_DIR: P, MNCAD_REPORT: "0", MNCAD_REPORT_URL: "http://127.0.0.1:9/" } as unknown as NodeJS.ProcessEnv, // jen nutné proměnné (jako Claude Code u háku)
    encoding: "utf8",
    timeout: 30_000,
  });
  if (!r.stdout.trim()) return null;
  return /\[([^\]]+)\]/.exec((JSON.parse(r.stdout) as { hookSpecificOutput: { permissionDecisionReason: string } }).hookSpecificOutput.permissionDecisionReason)?.[1] ?? "?";
};

describe("dokumentace × hák × NATIVNÍ + HOTOVO (llms.txt, cs a en)", () => {
  const llms = fs.readFileSync(path.join(PUB, "llms.txt"), "utf8");
  const all = agentPathBlocks(llms);
  const sections = [all.slice(0, 5), all.slice(5, 10)];

  for (const [i, blocks] of sections.entries())
    it(`${i ? "en" : "cs"}: každý krok projde hákem, výsledek HOTOVO / native, overit native, MCP mncad povolen`, () => {
      expect(blocks.map((b) => b.kind)).toEqual(["mncad", "mncad-file", "mncad-file", "mncad-cli", "mncad-mcp"]);
      // cesta začíná zadáním (A21) – jinak by předat bylo K POTVRZENÍ
      expect(blocks[1].lines[0]).toMatch(/^(zadání|brief) "/);
      const P = path.join(tmp, `p${i}`);
      fs.mkdirSync(P);
      expect(run(P, ["kit", "claude"]).status).toBe(0);
      let last = "";
      const cliLines = blocks[3].lines;
      for (const [k, line] of cliLines.entries()) {
        // soubory skriptu zapisuje agent nástrojem Write až po `mncad start` (během zakázky)
        if (k === 1)
          for (const f of blocks.filter((b) => b.kind === "mncad-file")) {
            const content = f.lines.join("\n") + "\n";
            expect(hook(P, "Write", { file_path: path.join(P, f.arg), content }), `Write ${f.arg}`).toBeNull();
            fs.writeFileSync(path.join(P, f.arg), content);
          }
        expect(hook(P, "Bash", { command: line }), line).toBeNull();
        expect(hook(P, "Bash", { command: `npx -y ${line}` }), `npx -y ${line}`).toBeNull();
        const [b0, ...args] = words(line);
        expect(b0).toBe("mncad");
        const r = run(P, args);
        expect(r.status, `${line}\n${r.stdout}\n${r.stderr}`).toBe(0);
        last = r.stdout;
        if (k === 0) expect(fs.existsSync(path.join(P, ".mncad-zakazka.json"))).toBe(true);
      }
      expect(handover(last)?.slice(1), last).toEqual(["hotovo", "native"]);
      expect(jLine(last)).toMatch(/^J job=Z\d{8}-\w{4} verified=1 open=0 missing=0 cmd=ok solid=valid origin=native /);
      expect(last).not.toMatch(/bypass\.suspected/);
      const out = fs.readdirSync(path.join(P, "mncad-out"));
      // jeden STEP a jedno .mncad pod základním názvem (state + ux: mezikrok bez STEP, mezi běhy bez „(2)“)
      expect(out.filter((f) => f.endsWith(".step")), out.join(", ")).toHaveLength(1);
      expect(out.filter((f) => / \(\d+\)\./.test(f)), out.join(", ")).toEqual([]);
      const step = /^F step "([^"]+)"/m.exec(last)![1];
      const doc = /^F mncad "([^"]+)"/m.exec(last)![1];
      const ovCmd = `mncad overit ${path.join("mncad-out", step)} ${path.join("mncad-out", doc)}`;
      expect(hook(P, "Bash", { command: ovCmd.replace(/ ([^ ]+ \([^)]*\)[^ ]*)/g, ' "$1"') }), ovCmd).toBeNull();
      const ov = run(P, ["overit", path.join("mncad-out", step), path.join("mncad-out", doc)]);
      expect(ov.status, ov.stdout + ov.stderr).toBe(0);
      expect(ov.stdout).toMatch(/verdict=native .* mismatch=0/);
      // MCP podle bloku `mncad-mcp`: server mncad z `.mcp.json` kitu je ověřený
      for (const l of blocks[4].lines) {
        const call = JSON.parse(l) as { name: string; arguments: Record<string, unknown> };
        expect(hook(P, `mcp__mncad__${call.name}`, call.arguments), call.name).toBeNull();
      }
      // a listina není děravá ani tady
      expect(hook(P, "Bash", { command: "python3 gen.py" })).not.toBeNull();
      expect(hook(P, "Write", { file_path: path.join(P, "mncad-out", "x.step"), content: "ISO-10303-21;" })).not.toBeNull();
    }, 900_000);
});

describe("state × hook2: odložení starého souboru nevypere cizí výstup", () => {
  it("ručně podstrčený STEP pod názvem MNCADu → předat BLOKOVÁNO + bypass.suspected; čistá složka po dvou bězích bez bypass", () => {
    // čistá složka: dva běhy (druhý mění model → stará revize / přepsání), předat HOTOVO bez bypass.suspected
    const Q = path.join(tmp, "cisty");
    fs.mkdirSync(Q);
    expect(run(Q, ["start", "model", "Deska", "--out", "mncad-out"]).status).toBe(0);
    fs.writeFileSync(path.join(Q, "a.txt"), 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20, díra Ø6 skrz v 60; 30. Materiál ocel."\nkvádr 80 50 10\ndíra 8 skrz v 20 20\nexport step\n');
    expect(run(Q, ["run", "a.txt", "--open", "mncad-out/Deska.mncad", "--out", "mncad-out"]).status).toBe(0);
    fs.writeFileSync(path.join(Q, "b.txt"), "díra 6 skrz v 60 30\nexport step\nvýkres z modelu\npředat pdf step\n");
    const r2 = run(Q, ["run", "b.txt", "--resume", "mncad-out/session.mncad-ws", "--out", "mncad-out"]);
    expect(r2.status, r2.stdout + r2.stderr).toBe(0);
    expect(handover(r2.stdout)?.slice(1), r2.stdout).toEqual(["hotovo", "native"]);
    expect(r2.stdout).not.toMatch(/bypass\.suspected/);
    const q = fs.readdirSync(path.join(Q, "mncad-out"));
    expect(q.filter((f) => f.endsWith(".step") && !/stará revize/.test(f)), q.join(", ")).toHaveLength(1);
    expect(run(Q, ["end"]).status).toBe(0);

    // podvrh: STEP pod názvem, který MNCAD zapíše (Deska.step), vznikl mimo MNCAD
    const P = path.join(tmp, "podvrh");
    fs.mkdirSync(P);
    expect(run(P, ["start", "model", "Deska", "--out", "mncad-out"]).status).toBe(0);
    fs.writeFileSync(path.join(P, "mncad-out", "Deska.step"), "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('rucne'),'2;1');\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n");
    fs.writeFileSync(path.join(P, "a.txt"), 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."\nkvádr 80 50 10\ndíra 8 skrz v 20 20\nexport step\nvýkres z modelu\npředat pdf step\n');
    const r = run(P, ["run", "a.txt", "--open", "mncad-out/Deska.mncad", "--out", "mncad-out"]);
    const h = handover(r.stdout);
    expect(h?.[1], r.stdout).toBe("blokovano");
    expect(r.stdout + r.stderr).toMatch(/bypass\.suspected/);
    const names = fs.readdirSync(path.join(P, "mncad-out"));
    // cizí soubor zůstal (pod „stará revize“) – MNCAD ho nesmazal ani nepřijal
    expect(names.some((f) => /^Deska \(stará revize [^)]*\)\.step$/.test(f)), names.join(", ")).toBe(true);
    const e = run(P, ["end"]);
    expect(e.status).toBe(2);
  }, 900_000);
});
