/**
 * Vlna 26 N22-03 + A7 (skutečné jádro): kolize velké sestavy – shoda hrubé fáze s plným přesným výpočtem na syntetické sadě,
 * částečný výsledek s pokrytím, pokračování jen v neurčených dvojicích, uložení mezi běhy.
 * `MNCAD_BIG=1` navíc změří sestavu 422 těles (cíl ≤ 300 s; výsledek vypíše).
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearInterferenceCache, interference } from "../asm-kernel";
import { clearPairGapCache, pairGapStats } from "../pair-gap";
import type { CadDoc, Feature } from "../types";
import { realKernel } from "../w26drobnosti/real-run";
import { clashCsv, coverage, coverageText, openOf, staticRows } from "./clash-run";

beforeAll(async () => void (await realKernel()), 60_000);
beforeEach(() => {
  clearInterferenceCache();
  clearPairGapCache();
});
const part = (name: string, features: Partial<Feature>[]) => ({ app: "mnastrojarna-cad", version: 2, name, kind: "part", material: "ocel", features }) as unknown as CadDoc;
const box = (id: string, position: number[], size: number[], mode = "new") => ({ id, name: id, type: "box", size, position, centered: false, mode }) as Partial<Feature>;
const cyl = (id: string, position: number[], radius: number, height: number, mode = "new") => ({ id, name: id, type: "cylinder", radius, height, position, axis: "Z", mode }) as Partial<Feature>;
const comp = (id: string, doc: CadDoc, position: number[], rotation = [0, 0, 0]) => ({ id, name: `${doc.name} ${id}`, source: { kind: "part", doc }, placement: { position, rotation } });

/** buňky nástroje: deska s 6 děrami, 6 kolíků (vůle 0,1 / dosednutí / přesah), 6 šroubů s hlavou, vložky natočené */
export function tool(cells: number, variants = 6, holes = 0): CadDoc {
  const HX = [20, 60, 100, 20, 60, 100];
  const HY = [20, 20, 20, 60, 60, 60];
  const comps: unknown[] = [];
  for (let c = 0; c < cells; c++) {
    const v = c % variants;
    const ox = (c % 6) * 130;
    const oy = Math.floor(c / 6) * 90;
    const plate = part(`Deska ${v}`, [box("b", [0, 0, 0], [125, 85, 20 + v]), ...HX.map((x, i) => cyl(`d${i}`, [x, HY[i], -1], 5, 40, "cut")), ...Array.from({ length: holes }, (_, i) => cyl(`m${i}`, [6 + (i % 23) * 5, 32 + Math.floor(i / 23) * 5, -1], 1.6, 40, "cut"))]);
    comps.push(comp(`p${c}`, plate, [ox, oy, 0]));
    HX.forEach((x, i) => {
      // kolík 3 má každou třetí buňku přesah 0,2 mm (skutečná kolize), jinak vůle 0,1 mm
      const r = i === 3 && c % 3 === 0 ? 5.2 : i > 3 ? 4 : 4.9; // i > 3: vůle 1 mm – rozhodne síť
      comps.push(comp(`k${c}_${i}`, part(`Kolík ${r}`, [cyl("c", [0, 0, 0], r, 18), cyl("h", [0, 0, 18], 3, 6, "add")]), [ox + x, oy + HY[i], 1]));
    });
    for (let i = 0; i < 6; i++) comps.push(comp(`v${c}_${i}`, part(`Vložka ${i % 3}`, [box("a", [-6, -6, 0], [12, 12, 10 + (i % 3)]), cyl("o", [0, 0, -1], 3, 30, "cut")]), [ox + 40 + (i % 3) * 20, oy + 30 + Math.floor(i / 3) * 14, 20 + v], [0, 0, 15 * i]));
  }
  return { app: "mnastrojarna-cad", version: 2, name: "Nástroj", kind: "assembly", material: "ocel", features: [], components: comps } as unknown as CadDoc;
}
const sig = (l: { aPath?: string[]; bPath?: string[]; volume: number }[]) => l.map((x) => `${x.aPath!.join("/")}|${x.bPath!.join("/")}|${x.volume.toFixed(3)}`);

describe("N22-03 / A7 kolize velké sestavy", () => {
  it("hrubá fáze nad sítěmi dá přesně stejné kolize jako plný přesný výpočet", async () => {
    const d = tool(4);
    const fast = await interference(d);
    expect(fast.stats.meshed ?? 0).toBeGreaterThan(5);
    const full = await interference(d, 1e-3, { full: true });
    expect(sig(fast)).toEqual(sig(full));
    expect(fast.length).toBeGreaterThan(0);
    expect(coverage(fast.stats)).toBe(1);
  }, 240_000);

  it("časový limit: částečný výsledek s pokrytím a seznamem dvojic; pokračování počítá jen zbytek a dojde ke stejnému výsledku", async () => {
    const d = tool(4);
    const whole = sig(await interference(d));
    clearInterferenceCache();
    const first = await interference(d, 1e-3, { ms: 0 });
    const open0 = openOf(first.stats);
    expect(open0).toBeGreaterThan(0);
    expect(coverage(first.stats)).toBeLessThan(1);
    expect(coverageText(first.stats)).not.toBe("100 %");
    expect(first.stats.open![0].why).toBe("time");
    let rounds = 0;
    let last = first;
    let exact = first.stats.exact;
    while (openOf(last.stats) && rounds++ < 500) {
      const before = openOf(last.stats);
      last = await interference(d, 1e-3, { ms: 150 });
      expect(openOf(last.stats)).toBeLessThan(before);
      exact += last.stats.exact;
    }
    expect(sig(last)).toEqual(whole);
    const all = await interference(d);
    expect(all.stats.exact).toBe(0); // vše z paměti dvojic
    expect(exact).toBeGreaterThan(0);
  }, 240_000);

  it("uložené dvojice mezi běhy: nový proces (prázdná paměť) nepočítá znovu nic hotového; změna dílu platí", async () => {
    const d = tool(2);
    const a = await interference(d, 1e-3, { fresh: true });
    expect(Object.keys(a.stats.fresh!).length).toBeGreaterThan(0);
    clearInterferenceCache();
    clearPairGapCache();
    const b = await interference(d, 1e-3, { seed: JSON.parse(JSON.stringify(a.stats.fresh)), fresh: true });
    expect(b.stats.exact + (b.stats.meshed ?? 0)).toBe(0);
    expect(sig(b)).toEqual(sig(a));
    clearInterferenceCache();
    const moved = { ...d, components: d.components!.map((c, i) => (i === 1 ? { ...c, placement: { ...c.placement, position: [c.placement.position[0] + 1, c.placement.position[1], 1] } } : c)) } as CadDoc;
    const c = await interference(moved, 1e-3, { seed: a.stats.fresh });
    expect(c.stats.exact + (c.stats.meshed ?? 0)).toBeGreaterThan(0);
    expect(c.length).toBe(a.length + 1);
  }, 240_000);

  it("tabulka CSV: nalezené i nevyhodnocené dvojice s důvodem", async () => {
    const d = tool(2);
    const p = await interference(d, 1e-3, { ms: 0 });
    const csv = clashCsv(staticRows(d, [], p.stats));
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(1 + openOf(p.stats));
    expect(lines[1]).toMatch(/NEVYHODNOCENO.*časovém limitu/);
  }, 120_000);

  it.runIf(process.env.MNCAD_BIG === "1")("měření: 422 těles", async () => {
    const d = tool(33, 33, Number(process.env.MNCAD_BIG_HOLES ?? 92));
    d.components = d.components!.slice(0, 422);
    for (const full of process.env.MNCAD_BIG_FULL === "1" ? [false, true] : [false]) {
      clearInterferenceCache();
      const t0 = Date.now();
      const r = await interference(d, 1e-3, { full });
      const { open: _o, fresh: _f, ...st } = r.stats;
      console.log(JSON.stringify({ full, s: (Date.now() - t0) / 1000, n: r.length, ...st, coverage: coverageText(r.stats), gap: pairGapStats }));
      expect(openOf(r.stats)).toBe(0);
    }
  }, 1_800_000);
});
