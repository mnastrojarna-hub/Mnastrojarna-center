/** Postup výroby z tolerancí (BD28-11): stupně přesnosti, kroky a co díl zdražuje. */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { modelRev } from "../engine/result-key";
import { runScript } from "../engine/run";
import { componentPaint } from "../asm-color";
import { makeKernelClient } from "../kernel-client";
import type { CadDoc } from "../types";
import { lookOn, measureColors } from "./measured";
import { asmTolOn, asmTolPaint, NO_TOL_COLOR, viewColors } from "./paint";
import { parseMbdLine } from "./parse";
import { CHANGE_COLOR, changesOf } from "./rev";
import { gradeOf, LEVEL_COLOR, levelOf, techOf } from "./tech";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");

it("pásmo → stupeň IT a náročnost", () => {
  expect(gradeOf(10, 0.015)).toBe(7);
  expect(gradeOf(10, 0.0149)).toBe(6);
  expect(gradeOf(120, 0.07)).toBe(8);
  expect(gradeOf(800, 0.4)).toBeGreaterThan(9); // nad 500 mm se počítá s největším rozměrem tabulek
  const n = { it: 99, ra: 99, form: 99, pos: 99 };
  expect([11, 9, 7, 6].map((it) => levelOf({ ...n, it }, "hole"))).toEqual([1, 2, 3, 4]);
  expect(levelOf({ ...n, ra: 3.2 }, "hole")).toBe(2);
  expect(levelOf({ ...n, ra: 3.2 }, "plane")).toBe(1);
});

it("rozbor", () => {
  for (const s of ["bez výkresu postup", "without drawing process", "ohne zeichnung ablauf"]) expect(parseMbdLine(s), s).toEqual({ kind: "mbd", op: "tech" });
  expect(parseMbdLine("bez výkresu postup barvy")).toEqual({ kind: "mbd", op: "tech", show: true });
  expect(parseMbdLine("ohne zeichnung ablauf farben aus")).toEqual({ kind: "mbd", op: "tech", show: false });
  expect(() => parseMbdLine("bez výkresu postup modře")).toThrow();
});

describe("skutečné jádro", async () => {
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const ws = new MemoryWorkspace();
  const host: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
  const run = async (s: string) => { const r = await runScript(ws, s, host); return { txt: formatConsole(r), doc: ws.present() as CadDoc }; };

  it("deska: vrtání, vystružení, broušení; barvy jen ve 3D; pohledy se střídají", async () => {
    const a = await run(`nový díl "Deska"
kvádr 120 80 25
díra 10 skrz v 15 15 25
díra 16 skrz v 105 65 25
díra 40 skrz v 60 50 25
díra závit M8 hloubka 16 v 60 12 25
tolerance plocha "Díra 1" H7
tolerance plocha "Díra 2" H6 poloha Ø0,02 A
tolerance plocha "Díra 3" H11
tolerance plocha spodní základna A rovinnost 0,01 Ra 0,8
bez výkresu postup`);
    expect(a.txt).not.toMatch(/^\s*✗/m);
    const rows = techOf(a.doc, (await kernel.topology({ ...a.doc, activeBody: undefined }))!.faces);
    const of = (w: RegExp) => rows.find((r) => w.test(r.what))!;
    expect(of(/H7/)).toMatchObject({ level: 3, steps: ["vrtat Ø9,8", "vystružit"], driver: ["H7"], easier: "H9" });
    expect(of(/H6/)).toMatchObject({ level: 4, driver: ["H6", "Ø0,02"], easier: "H7 · Ø0,05" });
    expect(of(/H6/).steps.slice(0, 3)).toEqual(["vrtat Ø15", "vyhrubovat Ø15,8", "brousit"]);
    expect(of(/H11/)).toMatchObject({ level: 1, driver: [] });
    expect(of(/M8/)).toMatchObject({ level: 1, steps: ["vrtat Ø6,8", "závitovat M8-6H"] });
    expect(of(/Ra 0,8/)).toMatchObject({ level: 4, easier: "0,02" });
    const rev = modelRev(a.doc);
    const b = await run("bez výkresu postup barvy");
    expect(modelRev(b.doc)).toBe(rev);
    expect(lookOn(b.doc, "cost")).toBe(true);
    expect(measureColors(b.doc)![of(/H7/).faces[0]]).toBe(LEVEL_COLOR[3]);
    expect(viewColors(b.doc)).toBeUndefined();
    // zápis měření přepne pohled na výsledek, vypnutí vrátí barvy dílu
    const c = await run("naměřeno 1.1 0,7");
    expect(c.doc.mbd?.look).toBeUndefined();
    const d = await run("bez výkresu postup barvy");
    expect(d.doc.mbd?.measured?.show).toBeUndefined();
    expect((await run('tolerance plocha "Díra 1" H8')).doc.mbd!.look && lookOn(ws.present() as CadDoc, "cost")).toBe(false);
    expect((await run("bez výkresu postup barvy vyp")).doc.mbd?.look).toBeUndefined();
  }, 240_000);

  it("změny proti předané revizi: seznam, barvy, legenda, změna tvaru", async () => {
    const files = memoryFileSink();
    const w2 = new MemoryWorkspace();
    const h2: EngineHost = { ...host, files };
    const go = async (s: string) => { const r = await runScript(w2, s, h2); return { txt: formatConsole(r), doc: w2.present() as CadDoc }; };
    const a = await go(`nový díl "Víko"
kvádr 80 50 20
díra 10 skrz v 15 15 20
díra 9 skrz v 60 30 20
tolerance plocha "Díra 1" H7
tolerance plocha horní dosedací
tolerance obecná ISO 2768-mK Ra 3,2
barvy odmítnout vše
bez výkresu změny
bez výkresu step`);
    expect(a.txt).toMatch(/✗.*porovnání začne po předání/);
    const rev = a.doc.mbd!.sent!.rev;
    expect((await go("bez výkresu změny")).txt).toMatch(/nezměnily/);
    const b = await go('tolerance plocha "Díra 1" H6\ntolerance plocha "Díra 2" H7\ntolerance plocha zrušit F3\ntolerance obecná ISO 2768-fH Ra 3,2\nbez výkresu změny barvy');
    expect(b.txt).not.toMatch(/^\s*✗/m);
    const c = changesOf(b.doc, (await kernel.topology({ ...b.doc, activeBody: undefined }))!.faces)!;
    expect(c.rev).toBe(rev);
    expect(c.list.map((x) => [x.kind, x.name, x.was, x.now])).toEqual([
      ["changed", "Díra 1", "Ø10 H7", "Ø10 H6"],
      ["new", "Díra 2", undefined, "Ø9 H7"],
      ["gone", "F3", "dosedací", undefined],
      ["changed", "Plochy bez údaje", "ISO 2768-mK, Ra 3,2", "ISO 2768-fH, Ra 3,2"],
    ]);
    const colors = measureColors(b.doc)!;
    expect([...new Set(Object.values(colors))].sort()).toEqual(Object.values(CHANGE_COLOR).sort());
    // tvar se změnil: díry se poznají podle prvku
    const d = await go('upravit "Kvádr 1" size.2=25');
    const e = changesOf(d.doc, (await kernel.topology({ ...d.doc, activeBody: undefined }))!.faces)!;
    expect(e.shape).toBe(true);
    expect(e.list.map((x) => x.kind)).toEqual(["changed", "new", "gone", "changed"]);
    expect(measureColors(d.doc)).toBeNull();
    // nové předání: porovnává se zase od něj
    expect((await go("barvy odmítnout vše\nbez výkresu step\nbez výkresu změny")).txt).toMatch(/nezměnily/);
  }, 240_000);

  it("sestava: barvy dílů a barvy tolerancí jsou dva pohledy; dílů, STEP ani revize se netýkají", async () => {
    const w2 = new MemoryWorkspace();
    const go = async (s: string) => { const r = await runScript(w2, s, host); return { txt: formatConsole(r), doc: w2.present() as CadDoc }; };
    const a = await go(`nový díl "Víko"
kvádr 80 50 20
díra 10 skrz v 15 15 20
barva #1f6fd1
tolerance plocha "Díra 1" H7
nový díl "Podložka"
kvádr 30 30 5
barva #2e9e4f
nová sestava "Sestava"
vložit "Víko" v 0 0 0 ukotvit
vložit "Víko" v 0 0 100
vložit "Podložka" v 0 0 50`);
    expect(a.txt).not.toMatch(/^\s*✗/m);
    const rev = modelRev(a.doc);
    const parts = a.doc.components!.map((c) => (c.source.kind === "part" ? c.source.doc : null));
    expect(asmTolPaint(a.doc, parts[0])).toBeNull();
    const b = await go("barvy podle tolerancí");
    expect(b.txt).toMatch(/dílů s údaji 1/);
    expect(modelRev(b.doc)).toBe(rev);
    const p0 = asmTolPaint(b.doc, parts[0])!;
    expect(p0.color).toBe(NO_TOL_COLOR);
    expect(Object.values(p0.faces!)).toEqual(["#d92b2b"]); // H7 podle šablony nástrojárny
    expect(asmTolPaint(b.doc, parts[2])).toEqual({ color: NO_TOL_COLOR });
    expect(componentPaint(b.doc.components![0])).toEqual({ color: "#1f6fd1" }); // soubory berou dál barvu dílu
    expect(asmTolOn(b.doc)).toBe(true);
    const c = await go("barvy podle tolerancí vyp");
    expect(c.doc.mbd).toBeUndefined();
  }, 240_000);

  it("kalený čep", async () => {
    const a = await run(`nový díl "Čep"
válec 10 60
tolerance plocha "Válec 1" h6 Ra 0,2`);
    expect(a.txt).not.toMatch(/^\s*✗/m);
    const [r] = techOf(a.doc, (await kernel.topology({ ...a.doc, activeBody: undefined }))!.faces);
    expect(r).toMatchObject({ level: 4, steps: ["soustružit hrubě a načisto", "brousit", "lapovat nebo superfinišovat"], driver: ["h6", "Ra 0,2"], easier: "h7 · Ra 0,8" });
  }, 60_000);
});
