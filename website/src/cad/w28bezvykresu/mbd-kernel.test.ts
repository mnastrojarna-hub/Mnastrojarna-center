/** Bezvýkresová dokumentace se skutečným jádrem: údaje u ploch → barvy → STEP → čtení zpět; změna modelu; výkres. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { CadDoc } from "../types";
import { docToScript } from "../doc-script";
import { readStepPaint } from "../w27barvy/step-paint";
import { readStepLegend } from "./legend-step";
import { legendOf, mbdColors, paintStale } from "./paint";
import { sheetsBehind } from "./sheet-state";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

/** deska 80 × 50 × 20, čep Ø16 nahoře, dvě díry Ø10, závit M8 */
const PART = `nový díl "Přípravek"
kvádr 80 50 20
válec 16 15 v 40 25 20
díra 10 skrz v 15 15 20
díra 10 skrz v 65 35 20
díra M8 skrz v 15 38 20`;

describe("bezvýkresová dokumentace – skutečné jádro", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  const start = () => {
    const ws = new MemoryWorkspace();
    const host = hostOf();
    return { host, run: async (s: string) => { const r = await runScript(ws, s, host); return { r, txt: formatConsole(r), doc: ws.present() as CadDoc }; } };
  };
  const ALL = `${PART}\nbarvy potvrdit vše\nbarvy podle tolerancí`;
  /** co je na ploše podle legendy: význam → druh plochy z geometrie */
  const rows = (d: CadDoc) => Object.fromEntries(legendOf(d).map((r) => [r.when, r.faces.length]));

  it("díra / čep rozpozná orientace plochy, návrhy se samy nepoužijí a barvy sedí na plochách", async () => {
    const { run } = start();
    const a = await run(`${PART}\nbarvy podle tolerancí`);
    expect(a.doc.functional ?? []).toEqual([]);
    expect(a.txt).toContain("návrhy k potvrzení: 4");
    expect(rows(a.doc)).toEqual({ thread: 1, general: 10 });
    const t = await kernel.topology(a.doc);
    const cyl = t!.faces.filter((f) => f.cyl).map((f) => [Math.round(2 * f.cyl!.r * 10) / 10, !!f.cyl!.inner]);
    expect(cyl.sort()).toEqual([[10, true], [10, true], [16, false], [6.8, true]].sort());
    const b = await run("barvy potvrdit vše");
    expect(rows(b.doc)).toEqual({ thread: 1, "fit:H7": 2, "fit:shaft": 1, seat: 1, general: 6 });
    const c = await run("barvy navrhnout");
    expect(c.txt).toContain("žádný návrh");
  }, 240_000);

  it("odmítne uložení na rovinu, malé písmeno na díru a cizí závit; třídu závitu dá prvku díry", async () => {
    const { run } = start();
    const a = await run(`${PART}\ntolerance plocha horní H7`);
    expect(a.txt).toMatch(/není válcová plocha/);
    expect((await run('tolerance plocha "Díra 1" g6')).txt).toMatch(/je díra/);
    expect((await run('tolerance plocha "Díra 3" M10')).txt).toMatch(/má v modelu závit M8/);
    const b = await run('tolerance plocha "Díra 3" M8-6G');
    expect(b.doc.features.find((f) => f.name === "Díra 3")).toMatchObject({ threadClass: "6G" });
    expect(b.doc.functional ?? []).toEqual([]);
  }, 240_000);

  it("starší příkaz funkční barvu také přepočítá", async () => {
    const { run } = start();
    await run(`${PART}\nbarvy podle tolerancí`);
    const a = await run('funkční "Díra 1" H7');
    expect(paintStale(a.doc)).toBe(false);
    expect(rows(a.doc)).toMatchObject({ "fit:H7": 1 });
  }, 240_000);

  it("změna modelu: údaje i barvy zůstanou na správných plochách", async () => {
    const { run } = start();
    await run(ALL);
    const x = await run('upravit "Válec 1" height=22\nupravit "Díra 2" position=60;30;20\nzkosit 1 hrany E1');
    expect(paintStale(x.doc)).toBe(false);
    expect(x.txt).toContain("přepočítány na nynější model");
    const t = (await kernel.topology(x.doc))!;
    const of = (when: string) => legendOf(x.doc).find((r) => r.when === when)?.faces.map((i) => t.faces.find((f) => f.index === i)!) ?? [];
    expect(of("fit:H7").map((f) => 2 * f.cyl!.r)).toEqual([10, 10]);
    expect(of("fit:shaft").map((f) => 2 * f.cyl!.r)).toEqual([16]);
    expect(of("seat").map((f) => f.normal![2])).toEqual([-1]);
    expect(Object.keys(mbdColors(x.doc)!).length).toBe(t.faces.length);
  }, 240_000);

  it("STEP načtený zpět: správné barvy na správných plochách a legenda", async () => {
    const { run, host } = start();
    const a = await run(`${ALL}\nexport step`);
    const [name, { data: bytes }] = [...host.files.files].find(([n]) => /\.step$/.test(n))!;
    expect(readStepLegend(bytes).map((r) => [r.color, r.n])).toEqual(legendOf(a.doc).map((r) => [r.color, r.faces.length]));
    expect(Object.keys(readStepPaint(bytes).faces ?? {}).length || readStepPaint(bytes).color).toBeTruthy();
    expect(new TextDecoder().decode(bytes)).toContain("COLOUR_RGB('H7'");
    const ws = new MemoryWorkspace();
    const back = await runScript(ws, `otevřít "${name}"\nbarvy`, { ...hostOf(), inputs: memoryFileSource({ [name]: bytes }) });
    const d = ws.present() as CadDoc;
    const t = (await kernel.topology(d))!;
    const seen = t.faces.map((q) => [d.faceColors?.[q.index], q.cyl ? `${q.cyl.inner ? "in" : "out"}${Math.round(20 * q.cyl.r) / 10}` : `n${q.normal!.map((v) => Math.round(v) || 0)}`]);
    const col = (w: string) => legendOf(a.doc).find((r) => r.when === w)!.color;
    const at = (c: string) => seen.filter((q) => q[0] === c).map((q) => q[1]).sort();
    expect([at(col("fit:H7")), at(col("fit:shaft")), at(col("thread")), at(col("seat"))], formatConsole(back)).toEqual([["in10", "in10"], ["out16"], ["in6.8"], ["n0,0,-1"]]);
    expect(formatConsole(back)).toMatch(/díra Ø10/);
  }, 240_000);

  it("výkres nese tolerance modelu; po jejich změně se jen označí a přepíše ho až příkaz", async () => {
    const { run } = start();
    await run(ALL);
    const a = await run("výkres auto");
    expect(sheetsBehind(a.doc)).toEqual([]);
    const tol = (d: CadDoc) => JSON.stringify(d.drawings![0].annotations);
    expect(tol(a.doc)).toContain("H7");
    const b = await run('tolerance plocha "Díra 1" H8\ntolerance plocha "Díra 2" H8\nvýkres stav');
    expect(sheetsBehind(b.doc)).toEqual([0]);
    expect(tol(b.doc)).toBe(tol(a.doc));
    expect(b.r.entries.some((e) => e.code === "drawing.tolerances-older")).toBe(true);
    const c = await run("výkres aktualizovat tolerance");
    expect(sheetsBehind(c.doc)).toEqual([]);
    expect(tol(c.doc)).toContain("H8");
    expect(tol(c.doc)).not.toContain("H7");
    // jen jedna z dvojice děr: společný popis „2× Ø10“ toleranci nesmí převzít potichu
    const e = await run('tolerance plocha "Díra 1" H6\nvýkres aktualizovat tolerance');
    expect(e.txt).toMatch(/různou tolerancí v modelu \(Díra 1 H6, Díra 2 H8\)/);
    expect(tol(e.doc)).not.toContain("H6");
    expect(sheetsBehind(e.doc)).toEqual([0]);
  }, 240_000);

  it("soubor exportu je po změně tolerance starší; skript dokumentu údaje obnoví", async () => {
    const { run } = start();
    await run(`${ALL}\ntolerance plocha horní rovinnost 0,02 A Ra 0,8 základna B\nexport step`);
    const a = await run("exporty");
    expect(a.txt).not.toMatch(/tolerance.*starší|starší.*toleranc/);
    const b = await run('tolerance plocha "Díra 1" H8\nexporty');
    expect(b.txt).toMatch(/toleranc/);
    const script = docToScript(b.doc);
    const again = start();
    const c = await again.run(script.text);
    expect(c.r.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    const bare = (d: CadDoc) => d.functional!.map((m) => [m.kind, m.tol, m.ra, m.gtol, m.seat, m.label]).map((x) => JSON.stringify(x)).sort();
    expect(bare(c.doc)).toEqual(bare(b.doc));
    expect(rows(c.doc)).toEqual(rows(b.doc));
  }, 240_000);
});
