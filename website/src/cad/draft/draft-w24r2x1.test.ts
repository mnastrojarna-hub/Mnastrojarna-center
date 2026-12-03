/** Vlna 24, kolo 2 (stopa x1) – regresní testy příkazů samostatného 2D editoru. Neutrální geometrie. */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "./index";
import { runScript } from "./commands";
import { hatchArea } from "./annot/patterns";
import { plotModel } from "./layout/plot";
import { newDraftModel } from "./doc";
import type { DraftEntity, DraftModel } from "./model";
import { sessionFor, type DraftSession } from "./session";

let m: DraftModel;
let s: DraftSession;
const ok = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  for (const x of r.results) expect(x.error, `${x.input}`).toBeUndefined();
  return r.results;
};
const run = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  return r.results;
};
const byType = <T = DraftEntity>(t: string) => m.entities.filter((e) => e.type === t) as unknown as T[];

beforeEach(() => {
  setLang("cs");
  m = newDraftModel();
  s = sessionFor(m);
});

describe("B72 / 2DHS-010 – asociativní šrafa i bez GUI a nad sítí úseček", () => {
  it("skript: změna poloměru kružnice (vlastnost) přepočte šrafu bez ručního Hranice", () => {
    ok('kružnice 0,0 10; šrafa 0,0 ""');
    const id = byType<{ id: string }>("circle")[0].id;
    ok(`nastavit ${id} r 15`);
    expect(hatchArea(byType("hatch")[0] as never)).toBeCloseTo(Math.PI * 225, 1);
  });
  it("šrafa z vnitřního bodu nad čtyřmi úsečkami sleduje posun jedné z nich", () => {
    ok('úsečka 0,0 40,0 ""; úsečka 40,0 40,20 ""; úsečka 40,20 0,20 ""; úsečka 0,20 0,0 ""; šrafa 10,10 ""');
    const h0 = byType<{ seeds?: number[][]; boundary?: string[] }>("hatch")[0];
    expect(h0.seeds).toEqual([[10, 10]]);
    expect(h0.boundary).toHaveLength(4);
    expect(hatchArea(byType("hatch")[0] as never)).toBeCloseTo(800, 6);
    // pravou svislou úsečku posunout o 20 doprava a prodloužit vodorovné → oblast 60 × 20
    const [b, r, t] = byType<{ id: string }>("line").map((x) => x.id);
    ok(`nastavit ${b} b 60,0; nastavit ${t} a 60,20; nastavit ${r} a 60,0 b 60,20`);
    expect(hatchArea(byType("hatch")[0] as never)).toBeCloseTo(1200, 6);
  });
});

describe("B81 – SVG / PDF: typ čáry DASHED i u křivky se šířkou", () => {
  it("uzavřená křivka DASHED (ltscale 2, šířka 1,5) se vykreslí čárkovaně", () => {
    ok("polyčára 0,0 100,0 100,50 0,50 uzavřít");
    const id = byType<{ id: string }>("polyline")[0].id;
    ok(`vlastnosti ${id} typčáry DASHED měřítkočáry 2; nastavit ${id} width 1.5`);
    const p = byType<{ linetype?: string; width?: number }>("polyline")[0];
    expect(p.linetype).toBe("DASHED");
    expect(p.width).toBe(1.5);
    const page = plotModel(m);
    const strokes = page.items.filter((x) => x.k === "stroke") as { cmds: { k: string }[]; lw: number }[];
    // tloušťka = šířka × měřítko tisku (model se vejde na papír) – nejtlustší tah je ta křivka
    const wide = strokes.reduce((a, b) => (b.lw > a.lw ? b : a));
    expect(wide.lw).toBeGreaterThan(0.5);
    // čárky = mnoho dvojic M/L, ne jeden souvislý obrys
    expect(wide.cmds.filter((c) => c.k === "M").length).toBeGreaterThan(5);
  });
});
