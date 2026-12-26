/**
 * Vlna 25 kolo 3 (A10 / A22 / A13): DOPORUČENÁ cesta agenta při čistě nativní práci dá štítek NATIVNÍ, hlavičku J
 * origin=native verified=1 a `předat` HOTOVO – na každé cestě:
 *
 *  1. CLI `mncad start` → `mncad run … --open <zakázka>.mncad` → `mncad run … --resume session.mncad-ws` (skutečný svazek CLI);
 *  2. MCP stdio (`mncad mcp`): start → run → run → export (skutečný svazek, JSON-RPC po řádcích);
 *  3. engine jako `window.mncad.run` / konzole v prohlížeči: `zakázka začít` nad úvodní záložkou, příkazy v dalších bězích.
 *
 * Kolo 2: deník zakázky začaté mimo skript neobsahoval založení dokumentu – přehrání v čisté relaci nenašlo dokument
 * „<název>“ a poctivá práce dostala NEOVĚŘENO / BLOKOVÁNO (příčina a oprava: cad/job-genesis.ts). Negativní kontrola na každé
 * cestě: import hotového tělesa → S IMPORTEM, předání nikdy HOTOVO. Syntetická geometrie, neutrální názvy, hlášení vypnutá
 * (žádná síť).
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

const WEB = path.resolve(__dirname, "../../..");
const WASM = path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm");
const FONTS = path.join(WEB, "public", "fonts");

/** nativní práce rozdělená do dvou běhů (model, pak díra + výkres + předání) */
// vlna 25 kolo 4 (A21): zadání uživatele doslova hned v prvním běhu zakázky – předat s ním porovná rozměry
export const RUN1 = ['zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."', "kvádr 80 50 10"].join("\n");
export const RUN2 = ["díra 8 skrz v 20 20", "výkres z modelu", "předat"].join("\n");

let tmp: string;
let cli: string;
beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-w25c-")));
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  fs.mkdirSync(path.join(tmp, "dist"));
  cli = path.join(tmp, "dist", "mncad.mjs");
  await build.bundle({ outFile: cli });
}, 180_000);
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

/** prostředí agenta: svazek, jádro a písma z repozitáře, hlášení vypnutá (testy nikdy neposílají nic do sítě) */
const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, MNCAD_WASM: WASM, MNCAD_FONTS: FONTS, MNCAD_REPORT: "0", MNCAD_REPORT_URL: "http://127.0.0.1:9/", MNCAD_LANG: "cs", HOME: path.join(tmp, "home") }; // kolo 9 (msg): klíč pečeti zakázky (~/.mncad/job-key) jen v dočasném domově
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR"]) delete e[k];
  return e;
};
const mncad = (cwd: string, ...args: string[]) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: env(), encoding: "utf8", timeout: 240_000 });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const project = (name: string) => {
  const d = path.join(tmp, name);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
const jLine = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";
const handover = (out: string) => /^= L\d+ value "[^"]*" state=(\S+) .* origin=(\S+)$/m.exec(out);
const stepsIn = (dir: string) => fs.readdirSync(dir).filter((f) => f.endsWith(".step")).sort();

/** syntetický „hotový“ STEP jiného původu (pro negativní kontrolu importu): nativní kvádr bez zakázky */
function foreignStep(dir: string): string {
  fs.writeFileSync(path.join(dir, "tvar.txt"), "kvádr 80 50 10\nexport step jako cizi\n");
  const r = mncad(dir, "run", "tvar.txt", "--out", "gen", "--formats", "none");
  expect(r.code, r.out + r.err).toBe(0);
  fs.copyFileSync(path.join(dir, "gen", "cizi.step"), path.join(dir, "cizi.step"));
  return "cizi.step";
}

describe("doporučená cesta agenta → NATIVNÍ + verified=1 + předat HOTOVO (kolo 3)", () => {
  it("CLI: mncad start → run --open → run --resume; jeden STEP na export; mncad overit = native; import → S IMPORTEM", () => {
    const p = project("cli");
    const st = mncad(p, "start", "model", "Deska", "--out", "mncad-out");
    expect(st.code, st.err).toBe(0);
    expect(st.out).toMatch(/Pokračuj: mncad run skript\.txt --open "mncad-out\/Deska\.mncad" --out "mncad-out"/);
    fs.writeFileSync(path.join(p, "a.txt"), RUN1 + "\n");
    fs.writeFileSync(path.join(p, "b.txt"), RUN2.replace("předat", "export step\npředat") + "\n");
    // přesně podle výpisu `mncad start`
    const r1 = mncad(p, "run", "a.txt", "--open", "mncad-out/Deska.mncad", "--out", "mncad-out");
    expect(r1.code, r1.out).toBe(0);
    expect(jLine(r1.out)).toMatch(/^J job=Z\d{8}-\w{4} verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=none /); // kolo 9 (msg): běh zapsal jen .mncad – uložený projekt není výrobní výstup
    const r2 = mncad(p, "run", "b.txt", "--resume", "mncad-out/session.mncad-ws", "--out", "mncad-out");
    expect(r2.code, r2.out).toBe(0);
    expect(handover(r2.out)?.slice(1)).toEqual(["hotovo", "native"]);
    expect(jLine(r2.out)).toMatch(/^J job=Z\d{8}-\w{4} verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=ok /);
    // `export step` + závěr běhu = jeden STEP této revize (kolo 2: „X.step“ a „X (2).step“)
    const f2 = r2.out.match(/^F step "[^"]+"/gm) ?? [];
    expect(f2).toHaveLength(1);
    const out = path.join(p, "mncad-out");
    const steps = stepsIn(out);
    // vlna 25 kolo 4 (ux): běh 1 je mezikrok zakázky (ℹ out.job-interim – jen .mncad), STEP vydá až běh 2 (export step + předat)
    expect(r1.out).toMatch(/out\.job-interim|mezikrok zakázky/);
    expect(steps).toHaveLength(1);
    for (const s of steps) expect(stepOriginOf(new Uint8Array(fs.readFileSync(path.join(out, s))))?.kind).toBe("native");
    // ověření u příjemce: poslední STEP + poslední .mncad (deník) – NATIVNÍ, kód 0
    const lastStep = /^F step "([^"]+)"/m.exec(r2.out)![1];
    const lastDoc = /^F mncad "([^"]+)"/m.exec(r2.out)![1];
    const ov = mncad(p, "overit", path.join("mncad-out", lastStep), path.join("mncad-out", lastDoc));
    expect(ov.code, ov.out).toBe(0);
    expect(ov.out).toMatch(/verdict=native .* mismatch=0/);

    // negativní kontrola: tatáž cesta, ale model z importu hotového tělesa
    const n = project("cli-import");
    const foreign = foreignStep(n);
    expect(mncad(n, "start", "model", "Deska", "--out", "mncad-out").code).toBe(0);
    // vlna 25 kolo 7 (qr): předání BLOKOVÁNO = závěr běhu STEP nevydá (jen .mncad, ℹ out.handover-blocked) – štítek původu
    // se ověří na STEP z výslovného `export step` ve skriptu
    fs.writeFileSync(path.join(n, "c.txt"), `otevřít "${foreign}"\ndíra 8 skrz v 20 20\nexport step\npředat\n`);
    const ri = mncad(n, "run", "c.txt", "--open", "mncad-out/Deska.mncad", "--out", "mncad-out");
    expect(handover(ri.out)?.[1]).not.toBe("hotovo");
    expect(jLine(ri.out)).toMatch(/origin=imported/);
    expect(jLine(ri.out)).toMatch(/verified=0/);
    if (handover(ri.out)?.[1] === "blokovano") expect(ri.out).toMatch(/out\.handover-blocked|předání BLOKOVÁNO – ze závěru běhu/);
    const is = stepsIn(path.join(n, "mncad-out"));
    expect(is.length).toBeGreaterThan(0);
    for (const s of is) expect(stepOriginOf(new Uint8Array(fs.readFileSync(path.join(n, "mncad-out", s))))?.kind).toBe("imported");
  }, 600_000);

  it("MCP stdio: start → run → run → export: NATIVNÍ, předat HOTOVO, J verified=1; import → S IMPORTEM", async () => {
    const mcp = async (dir: string, calls: { name: string; arguments: Record<string, unknown> }[]) => {
      const ch = spawn(process.execPath, [cli, "mcp", "--out", "mncad-out"], { cwd: dir, env: env(), stdio: ["pipe", "pipe", "pipe"] });
      let buf = "";
      const waiting = new Map<number, (m: { result?: { content: { text: string }[]; isError?: boolean } }) => void>();
      ch.stdout.setEncoding("utf8");
      ch.stdout.on("data", (d: string) => {
        buf += d;
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line) continue;
          const m = JSON.parse(line) as { id: number };
          waiting.get(m.id)?.(m as never);
        }
      });
      let id = 0;
      const rpc = (method: string, params: unknown) =>
        new Promise<{ result?: { content: { text: string }[]; isError?: boolean; instructions?: string } }>((res) => {
          waiting.set(++id, res as never);
          ch.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
        });
      const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
      expect(JSON.stringify(init)).toContain("MNCAD");
      const texts: string[] = [];
      for (const c of calls) {
        const r = await rpc("tools/call", c);
        texts.push(r.result!.content.map((x) => x.text).join("\n"));
      }
      ch.stdin.end();
      await new Promise((r) => ch.once("close", r));
      return texts;
    };
    const p = project("mcp");
    const [start, run1, run2, exp] = await mcp(p, [
      { name: "start", arguments: { kind: "model", title: "Deska" } },
      { name: "run", arguments: { script: RUN1 } },
      { name: "run", arguments: { script: RUN2 } },
      { name: "export", arguments: { formats: "auto" } },
    ]);
    expect(start).toMatch(/zakázka Z\d{8}-\w{4} začata/);
    expect(jLine(run1)).toMatch(/cmd=ok solid=valid/);
    expect(handover(run2)?.slice(1)).toEqual(["hotovo", "native"]);
    expect(jLine(run2)).toMatch(/^J job=Z\d{8}-\w{4} verified=1 open=0 missing=0 cmd=ok solid=valid origin=native /);
    expect(jLine(exp)).toMatch(/verified=1 .*origin=native export=ok /);
    const steps = stepsIn(path.join(p, "mncad-out"));
    expect(steps).toHaveLength(1);
    expect(stepOriginOf(new Uint8Array(fs.readFileSync(path.join(p, "mncad-out", steps[0]))))?.kind).toBe("native");

    const n = project("mcp-import");
    const foreign = foreignStep(n);
    const [, imp] = await mcp(n, [
      { name: "start", arguments: { kind: "model", title: "Deska" } },
      { name: "run", arguments: { script: `otevřít "${foreign}"\npředat`, strict: false } },
    ]);
    expect(handover(imp)?.[1]).not.toBe("hotovo");
    expect(jLine(imp)).toMatch(/origin=imported/);
  }, 600_000);
});

describe("window.mncad.run / konzole (engine runReport): zakázka začít nad úvodní záložkou, práce v dalších bězích", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (inputs: Record<string, Uint8Array> = {}): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });
  beforeEach(() => clearProofs());

  it("tři běhy jako v konzoli: NATIVNÍ, předat HOTOVO, J origin=native verified=1; STEP NATIVNÍ", async () => {
    const ws = new MemoryWorkspace();
    const h = hostOf();
    const r0 = await runReport(ws, 'zakázka začít model "Deska"', h);
    expect(formatRun(r0, { protocol: "short" })).toMatch(/^J job=Z\d{8}-\w{4} /m);
    await runReport(ws, RUN1, h);
    const r2 = await runReport(ws, RUN2, h);
    const t2 = formatRun(r2, { protocol: "short" });

    expect(handover(t2)?.slice(1)).toEqual(["hotovo", "native"]);
    expect(jLine(t2)).toMatch(/verified=1 open=0 missing=0 cmd=ok solid=valid origin=native /);
    const h3 = hostOf();
    const r3 = await runReport(ws, "export step", h3);
    expect(jLine(formatRun(r3, { protocol: "short" }))).toMatch(/verified=1 .*origin=native export=ok /);
    const step = [...(h3.files as ReturnType<typeof memoryFileSink>).files.values()].find((f) => f.file.format === "step")!;
    expect(stepOriginOf(step.data)?.kind).toBe("native");
  }, 240_000);

  it("negativní: import hotového tělesa v zakázce → S IMPORTEM, předat nikdy HOTOVO", async () => {
    const ws0 = new MemoryWorkspace();
    const g = hostOf();
    await runReport(ws0, "kvádr 80 50 10\nexport step jako cizi", g);
    const cizi = [...(g.files as ReturnType<typeof memoryFileSink>).files.values()].find((f) => f.file.format === "step")!.data;
    const ws = new MemoryWorkspace();
    const h = hostOf({ "cizi.step": cizi });
    await runReport(ws, 'zakázka začít model "Deska"', h);
    const r = await runReport(ws, 'otevřít "cizi.step"\npředat', h);
    const t = formatRun(r, { protocol: "short" });
    expect(handover(t)?.[1]).not.toBe("hotovo");
    expect(jLine(t)).toMatch(/origin=imported/);
  }, 240_000);
});
