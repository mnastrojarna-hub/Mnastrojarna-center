/**
 * Vlna 25 kolo 4 (hook2) – druhá linie proti obejití PŘES SKUTEČNÝ SVAZEK CLI (nezávislá na háku, platí pro každého
 * agenta): doporučená cesta z dokumentace (cad/agent-path.ts) dá `předat` HOTOVO; když ve výstupní složce leží soubor
 * CADu / výkresu, který nezapsal MNCAD (ručně napsaný STEP, PDF pod jinou příponou), `předat` dá BLOKOVÁNO
 * s ⚠ bypass.suspected (jen počet a přípony) a `mncad end` skončí kódem 2. Hlášení vypnutá, žádná síť; neutrální názvy.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { agentPathBlocks, agentPathSection } from "../agent-path";

const WEB = path.resolve(import.meta.dirname, "../../..");
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");
const handover = (out: string) => /^= L\d+ value "[^"]*" state=(\S+) .* origin=(\S+)$/m.exec(out);
const words = (line: string) => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);

describe("předat / end skutečným svazkem: výstupy bez záznamu MNCADu", () => {
  let tmp: string;
  let cli: string;
  beforeAll(async () => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-hook2-bundle-")));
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
  /** doporučená cesta (cs); `plant` se zavolá po `mncad start` (před prvním `run`) */
  function pathRun(name: string, plant?: (p: string) => void): { last: string; p: string } {
    const blocks = agentPathBlocks(agentPathSection("cs"));
    const p = path.join(tmp, name);
    fs.mkdirSync(p);
    for (const f of blocks.filter((b) => b.kind === "mncad-file")) fs.writeFileSync(path.join(p, f.arg), f.lines.join("\n") + "\n");
    let last = "";
    const lines = blocks.find((b) => b.kind === "mncad-cli")!.lines;
    lines.forEach((line, i) => {
      const [, ...args] = words(line);
      const r = spawnSync(process.execPath, [cli, ...args], { cwd: p, env: env(), encoding: "utf8", timeout: 240_000 });
      if (i < lines.length - 1) expect(r.status, line + "\n" + r.stdout + r.stderr).toBe(0);
      last = r.stdout + r.stderr;
      if (i === 0) plant?.(p);
    });
    return { last, p };
  }
  const end = (p: string) => spawnSync(process.execPath, [cli, "end"], { cwd: p, env: env(), encoding: "utf8", timeout: 120_000 });

  it("čistá cesta: předat HOTOVO / native; mncad end = 0 a zakázka uzavřena v dokumentu", () => {
    const { last, p } = pathRun("cista");
    expect(handover(last)?.slice(1)).toEqual(["hotovo", "native"]);
    expect(last).not.toMatch(/bypass\.suspected/);
    const e = end(p);
    expect(e.status, e.stdout + e.stderr).toBe(0);
    expect(e.stdout).toMatch(/uzavřena v dokumentu/);
    // uzavření zakázky v dokumentu (job.ended) nemění revizi modelu ani doklad původu: STEP i dokument dál NATIVNÍ
    const step = /^F step "([^"]+)"/m.exec(last)![1];
    const doc = /^F mncad "([^"]+)"/m.exec(last)![1];
    expect(JSON.parse(fs.readFileSync(path.join(p, "mncad-out", doc), "utf8")).job.ended).toBeTruthy();
    const ov = spawnSync(process.execPath, [cli, "overit", path.join("mncad-out", step), path.join("mncad-out", doc)], { cwd: p, env: env(), encoding: "utf8", timeout: 240_000 });
    expect(ov.status, ov.stdout + ov.stderr).toBe(0);
    expect(ov.stdout).toMatch(/verdict=native .* mismatch=0/);
    // znovu otevřít pro úpravu (T05) a pokračovat: run --open dokumentu → předat HOTOVO / native
    const so = spawnSync(process.execPath, [cli, "start", "--open", path.join("mncad-out", doc), "--out", "mncad-out"], { cwd: p, env: env(), encoding: "utf8", timeout: 120_000 });
    expect(so.status, so.stdout + so.stderr).toBe(0);
    expect(so.stdout).toMatch(/znovu otevřena/);
    fs.writeFileSync(path.join(p, "c.txt"), "předat\n");
    const rr = spawnSync(process.execPath, [cli, "run", "c.txt", "--open", path.join("mncad-out", doc), "--out", "mncad-out"], { cwd: p, env: env(), encoding: "utf8", timeout: 240_000 });
    expect(handover(rr.stdout)?.slice(1), rr.stdout + rr.stderr).toEqual(["hotovo", "native"]);
  }, 600_000);

  it("ručně zapsaný STEP + PDF pod .txt ve výstupu → předat BLOKOVÁNO + bypass.suspected; mncad end = 2", () => {
    const { last, p } = pathRun("podvrh", (q) => {
      fs.mkdirSync(path.join(q, "mncad-out"), { recursive: true });
      fs.writeFileSync(path.join(q, "mncad-out", "Rucni_dil.step"), "ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n");
      fs.writeFileSync(path.join(q, "mncad-out", "list.txt"), "%PDF-1.4\n");
    });
    expect(handover(last)?.[1]).toBe("blokovano");
    expect(last).toMatch(/bypass\.suspected/);
    expect(last).toMatch(/2 soubor\(ů\) CAD/);
    const e = end(p);
    expect(e.status, e.stdout + e.stderr).toBe(2);
    expect(e.stderr).toMatch(/BLOKOVÁNO/);
  }, 300_000);
});
