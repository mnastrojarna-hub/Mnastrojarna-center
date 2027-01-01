import fs from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants } from "node:zlib";
import * as replicad from "replicad";
import ts from "typescript";
import { describe, expect, it } from "vitest";
// @ts-expect-error – sestavovací skript bez typů
import { START_AGENT } from "../../../scripts/rezy-startu.mjs";
import * as agent from "../agent";
import * as build from "../build";
import * as library from "../library";
import { SRC, chainTo, importsOf, startFiles } from "./start-graf";
import * as lateAgent from "./late-agent";
import * as lateBuild from "./late-build";
import * as lateLibrary from "./late-library";
import * as lateReplicad from "./late-replicad";

const PAGE = "components/cad/cad-app.tsx";
/** meze [kB] – při zavedení stránka 1780, vlákno 197 */
const PAGE_KB = 1900;
const WORKER_KB = 240;
const WORKER = "cad/cad.worker.ts";
const sources = (fs.readdirSync(SRC, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$|\.d\.ts$/.test(f)).map((f) => path.join(SRC, f));

/** program bez typů a poznámek po zabalení [kB] – bez balíčků a bez zkrácení jmen; skutečné stažení měří e2e cad-w28-start */
function packedKB(files: Iterable<string>): number {
  const o = { removeComments: true, jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 };
  const code = [...files].filter((f) => /\.tsx?$/.test(f)).map((f) => ts.transpileModule(fs.readFileSync(f, "utf8"), { compilerOptions: o, fileName: f }).outputText.replace(/^\s+/gm, ""));
  return Math.round(brotliCompressSync(code.join("\n"), { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length / 1000);
}

describe("odložené části startu (VE28-11)", () => {
  it("stránka při startu nestahuje rozbor příkazů, výkresy, stavbu modelu ani katalog", () => {
    const from = startFiles(PAGE);
    expect(from.size).toBeGreaterThan(500);
    for (const f of ["cad/agent.ts", "cad/build.ts", "cad/drawing.ts", "cad/drawing-dims.ts", "cad/drawing-recompute.ts", "cad/drawing-openpoints.ts", "cad/library/index.ts", "cad/engine/run.ts", "cad/engine/check.ts", "cad/help/tips/create.cs.ts", "components/cad/dfm-panel.tsx", "components/cad/strength-panel.tsx", "components/cad/flow-panel.tsx", "components/cad/materials-panel.tsx", "cad/w28material/library.ts", "cad/w28potrubi/flow.ts", "components/cad/circuit-panel.tsx", "components/cad/airframe-panel.tsx", "components/cad/aero-panel.tsx", "components/cad/wingload-panel.tsx", "cad/w28zatizeni/wing.ts", "cad/w28obvody/solve.ts", "components/cad/heat-panel.tsx", "components/cad/tunnel-panel.tsx", "components/cad/couple-panel.tsx", "cad/w28tunel/job.ts", "cad/w28tunel/lbm.wasm.ts", "components/cad/tech-panel.tsx", "components/cad/clash-panel.tsx", "components/cad/w27rozvin/face-panel.tsx", "components/cad/w27mcp/script-link.tsx"]) {
      expect(fs.existsSync(path.join(SRC, f)), f).toBe(true);
      expect(chainTo(from, f), `${f} se stahuje při startu stránky`).toEqual([]);
    }
  });
  it("výpočetní vlákno začne bez výkresů, sestav a prvků rozšíření", () => {
    const from = startFiles(WORKER);
    expect(chainTo(from, "cad/build.ts")).not.toEqual([]);
    for (const f of ["cad/drawing.ts", "cad/asm-kernel.ts", "cad/ext/index.ts", "cad/feat/index.ts", "cad/agent-asm.ts", "cad/agent.ts", "cad/compare.ts", "cad/formats/step-split.ts", "cad/w28start/kernel-late.ts"]) expect(chainTo(from, f), `${f} se stahuje se vláknem`).toEqual([]);
    // co ze stroje příkazů volá i jádro, by ve vlákně nikdo nenaplnil
    for (const f of START_AGENT as string[]) for (const w of [WORKER, "cad/w28start/kernel-late.ts"]) expect(chainTo(startFiles(w), `${f}.ts`)).toEqual([]);
  });
  it("mez velikosti programu při startu", () => {
    const [page, worker] = [packedKB(startFiles(PAGE).keys()), packedKB(startFiles(WORKER).keys())];
    // překročení = do startu přibyl velký kus; patří za `import()` / lazyPanel / kernel-late.ts, ne zvednout mez
    expect(page, "stránka [kB]").toBeLessThan(PAGE_KB);
    expect(worker, "vlákno [kB]").toBeLessThan(WORKER_KB);
  }, 60_000);
  it("náhrady mají všechno, co z nich moduly webu berou", () => {
    const pairs = [["replicad", replicad, lateReplicad], ["cad/build", build, lateBuild], ["cad/agent", agent, lateAgent], ["cad/library/index", library, lateLibrary]] as [string, Record<string, unknown>, Record<string, unknown>][];
    const missing: string[] = [];
    for (const f of sources) {
      const text = fs.readFileSync(f, "utf8");
      if (/w28start\/(late|fill)-/.test(f)) continue;
      for (const i of importsOf(f)) {
        const p = pairs.find(([n]) => n === i.from);
        if (!p || !i.to?.includes("w28start/late-")) continue;
        const ns = /^\* as (\w+)$/.exec(i.names)?.[1];
        const used = ns
          ? [...text.matchAll(new RegExp(`(?<![\\w.$])(?:${ns}|\\(${ns} as unknown as .*?\\}\\))\\.([A-Za-z_]\\w*)`, "g"))].map((m) => m[1])
          : (/\{([^}]*)\}/.exec(i.names)?.[1] ?? "").split(",").map((x) => x.trim()).filter((x) => x && !x.startsWith("type ")).map((x) => x.split(" as ")[0]);
        for (const n of used) if (p[1][n] !== undefined && !(n in p[2])) missing.push(`${path.relative(SRC, f)}: ${p[0]}.${n}`);
      }
    }
    expect([...new Set(missing)], "doplnit jméno do w28start/late-*.ts").toEqual([]);
  });
  it("soubor s náhradou nemá týž modul i přes import() – webpack by nahradil oba", () => {
    const both = sources.flatMap((f) => {
      const text = fs.readFileSync(f, "utf8");
      return importsOf(f).filter((i) => i.to?.includes("w28start/")).flatMap((i) => [...text.matchAll(/import\("([^"]+)"\)/g)].filter((m) => (m[1] === i.from || path.relative(SRC, path.resolve(path.dirname(f), m[1])) === i.from) && !/\/fill-/.test(i.to ?? "") && !/w28start/.test(i.from)).map((m) => `${path.relative(SRC, f)}: ${m[1]}`));
    });
    expect(both).toEqual([]);
  });
  it("naplnění předá skutečné funkce", () => {
    for (const [real, late] of [[replicad, lateReplicad], [build, lateBuild], [agent, lateAgent], [library, lateLibrary]] as [Record<string, unknown>, Record<string, unknown> & { fill(m: unknown): void }][]) {
      late.fill(real);
      for (const n of Object.keys(late)) if (n !== "fill") expect(late[n], n).toBe(real[n]);
    }
  });
  it("seznam příkazů pro window.mcad.commands() před stažením příkazů je čerstvý (MCAD_PRIKAZY=1 ho zapíše)", () => {
    const file = path.resolve(SRC, "../public/cad/prikazy.json");
    const now = `[\n${agent.AGENT_COMMANDS.map((c) => JSON.stringify(c.cmd)).join(",\n")}\n]\n`;
    if (process.env.MCAD_PRIKAZY) fs.writeFileSync(file, now);
    expect(fs.readFileSync(file, "utf8")).toBe(now);
  });
});
