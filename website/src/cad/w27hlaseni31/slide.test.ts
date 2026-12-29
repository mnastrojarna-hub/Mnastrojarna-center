/** Vlna 27: klouzání v dotyku se rozhodne přesně (dřív „kolize mezi polohami nepotvrzeny“ za každý krok), skutečný průchod se dál najde. */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { makeKernelClient } from "../kernel-client";
import { slideShift, slideSpan, SlideProofs } from "./slide";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];

describe("klouzání bez jádra", () => {
  it("přímka s proměnnou rychlostí ano, oblouk ne; obrat uvnitř úseku prodlouží dráhu ke krajní poloze", () => {
    expect(slideSpan([0, 0, 0], [0, 0, 10], { t: [0, 0, 9], f: 0.5 })).toEqual({ from: [0, 0, 0], to: [0, 0, 10] });
    expect(slideSpan([0, 0, 0], [0, 0, 10], { t: [1, 0, 5], f: 0.5 })).toBeNull();
    const turn = slideSpan([0, 0, 0], [0, 0, 0], { t: [0, 0, 4], f: 0.5 })!;
    expect(Math.max(turn.from[2], turn.to[2])).toBeCloseTo(4, 9);
    // parabola s vrcholem mezi půlkou a koncem
    const past = slideSpan([0, 0, 0], [0, 0, 6], { t: [0, 0, 7], f: 0.5 })!;
    expect(Math.max(past.from[2], past.to[2])).toBeGreaterThan(7);
  });
  it("natočení rotačního tělesa kolem jeho osy je nulový posuv, jiné natočení posuv není", () => {
    const Rz90 = [0, -1, 0, 1, 0, 0, 0, 0, 1];
    expect(slideShift({ R: I, t: [0, 0, 0] }, { R: Rz90, t: [5, 5, 3] }, { c: [0, 5, 0], u: [0, 0, 1] })).toEqual([0, 0, 3].map((v) => expect.closeTo(v, 12)));
    expect(slideShift({ R: I, t: [0, 0, 0] }, { R: Rz90, t: [0, 0, 0] }, { c: [0, 0, 0], u: [1, 0, 0] })).toBeNull();
    expect(slideShift({ R: I, t: [0, 0, 0] }, { R: Rz90, t: [0, 0, 0] }, null)).toBeNull();
  });
  it("dokázaná dráha platí pro zpětný zdvih, mezera mezi dráhami ne", () => {
    const p = new SlideProofs();
    p.add("k", I, [0, 0, 0], [0, 0, 5]);
    p.add("k", I, [0, 0, 8], [0, 0, 12]);
    expect(p.has("k", I, [0, 0, 4], [0, 0, 1])).toBe(true);
    expect(p.has("k", I, [0, 0, 4], [0, 0, 9])).toBe(false);
    p.add("k", I, [0, 0, 9], [0, 0, 4]);
    expect(p.has("k", I, [0, 0, 12], [0, 0, 0])).toBe(true);
    expect(p.has("k", I, [1, 0, 4], [1, 0, 1])).toBe(false);
  });
});

const PARTS = ['nový díl "Pouzdro"', "válec 40 60", "díra 20 skrz v 0 0 60", 'nový díl "Čep"', "válec 20 5"];
const GUIDE = (b: string) => [`nová sestava "S"`, `vložit "${b}" ukotvit`, 'vložit "Čep" v 0 0 40', `sestava vazba souosost "Čep" válcová "${b}" válcová Ø20`, `sestava vazba vzdálenost "Čep" -Z "${b}" +Z název "Z"`];

describe("klouzání v sestavě (jádro)", async () => {
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
  await kernel.init();
  const go = async (lines: string[]) => {
    const host: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    const r = await runScript(new MemoryWorkspace(), lines.join("\n"), host);
    expect(r.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    return { codes: new Set(r.entries.map((e) => e.code)), text: formatConsole(r) };
  };
  it("čep v pouzdru bez vůle tam a zpět (sinus): spojitě bez průniku", async () => {
    const r = await go([...PARTS, ...GUIDE("Pouzdro"), 'pohyb motor lineární vazba "Z" -20..-50 tam a zpět', "pohyb kroky 13 čas 2 kolize"]);
    expect([r.codes.has("clash.uncertain"), r.codes.has("clash.real")]).toEqual([false, false]);
  }, 120_000);
  it("přidržovač stojí na plechu až do začátku návratu: mezi kroky se nezaboří (nastavení další fáze platí až od jejího začátku)", async () => {
    const r = await go([
      'nový díl "Plech"', "kvádr 80 80 1", 'nový díl "Deska"', "kvádr 80 80 10", 'nový díl "Přidržovač"', "kvádr 30 30 8",
      'nová sestava "S"', 'vložit "Plech" ukotvit', 'vložit "Deska" v 0 0 40', 'vložit "Přidržovač" v 5 5 11',
      'sestava vazba vzdálenost "Deska" spodní "Plech" horní hodnota 39 název "ZDVIH"',
      'sestava vazba zarovnat "Deska" +X "Plech" +X', 'sestava vazba zarovnat "Deska" +Y "Plech" +Y',
      'sestava vazba zámek "Přidržovač" "Deska" název "NESENÍ"',
      'sestava vazba vzdálenost "Přidržovač" spodní "Plech" horní hodnota 10 název "MEZERA"', 'sestava vazba "MEZERA" potlačit',
      'pohyb fáze "Nájezd"',
      'pohyb fáze "Sevření" při vazba "MEZERA" <= 0 potlačit vazba "NESENÍ" zapnout vazba "MEZERA"',
      'pohyb fáze "Návrat" při vazba "ZDVIH" >= 30 zapnout vazba "NESENÍ" potlačit vazba "MEZERA"',
      'pohyb motor lineární vazba "ZDVIH" 39..27 pak 39 kroky 24 kolize',
    ]);
    expect([r.codes.has("clash.real"), r.codes.has("clash.uncertain")]).toEqual([false, false]);
  }, 120_000);
  it("desky s dírami klouzající po sobě: spojitě bez průniku; čep napříč pohybu deska dál najde", async () => {
    const plates = ['nový díl "Deska"', "kvádr 200 120 20", "díra 9 skrz v 30 60 20", "díra 9 skrz v 100 60 20", 'nový díl "Vozík"', "kvádr 60 60 15", "díra 5 skrz v 10 10 15", "díra M6 průchozí v 45 45 15", 'nový díl "Kolík"', "válec 10 40"];
    const asm = (y: number) => ['nová sestava "S"', 'vložit "Deska" ukotvit', 'vložit "Vozík" v 0 30 20', `vložit "Kolík" ukotvit v 100 ${y} 20.5`, 'sestava vazba vzdálenost "Vozík" -X "Deska" -X 0 název "Z"', 'pohyb motor lineární vazba "Z" 0..-140 tam a zpět', "pohyb kroky 7 čas 2 kolize"];
    const free = await go([...plates, ...asm(110)]);
    expect([free.codes.has("clash.uncertain"), free.codes.has("clash.real")]).toEqual([false, false]);
    expect(free.text).toMatch(/kontrolováno spojitě i mezi polohami/);
    // kolík v cestě mezi polohami
    const hit = await go([...plates, ...asm(60)]);
    expect(hit.codes.has("clash.real")).toBe(true);
  }, 120_000);
  it("otáčení hladkého čepu v dotyku: spojitě bez průniku", async () => {
    const r = await go([...PARTS, ...GUIDE("Pouzdro").slice(0, 3), 'sestava vazba závěs "Čep" Ø20 -Z "Pouzdro" Ø20 -Z', "pohyb motor rotační vazba 1 0..360", "pohyb kroky 5 čas 2 kolize"]);
    expect([r.codes.has("clash.uncertain"), r.codes.has("clash.real")]).toEqual([false, false]);
  }, 120_000);
  it("nákružek uvnitř pouzdra mezi dvěma polohami: průnik se najde", async () => {
    const ring = ['nový díl "Nákružek"', "válec 40 60", "díra 19 skrz v 0 0 60", "válec 20 29 v 0 0 0 odebrat", "válec 20 29 v 0 0 31 odebrat", 'nový díl "Čep"', "válec 20 5"];
    const r = await go([...ring, ...GUIDE("Nákružek"), 'pohyb motor lineární vazba "Z" -20..-60', "pohyb kroky 1 čas 2 kolize"]);
    expect(r.text).toMatch(/„Čep“ × „Nákružek“ mezi kroky 0 a 1 .*průnik/); // v krocích ani v půlce není
  }, 120_000);
  it("otáčení čepu s perem v drážce: nikdy „bez průniku“", async () => {
    const r = await go(['nový díl "Pouzdro"', "válec 40 60", "díra 20 skrz v 0 0 60", "kvádr 4 28 60 odebrat", 'nový díl "Čep"', "válec 20 5", "kvádr 4 28 5", ...GUIDE("Pouzdro").slice(0, 3), 'sestava vazba závěs "Čep" Ø20 -Z "Pouzdro" Ø20 -Z', "pohyb motor rotační vazba 1 0..180", "pohyb kroky 1 čas 2 kolize"]);
    expect(r.codes.has("clash.uncertain") || r.codes.has("clash.real")).toBe(true);
  }, 120_000);
});
