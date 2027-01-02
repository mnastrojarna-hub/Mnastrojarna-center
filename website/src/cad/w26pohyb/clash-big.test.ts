/**
 * Vlna 26 N22-03 + A7 (skutečné jádro): kolize velké sestavy – shoda hrubé fáze s plným přesným výpočtem na syntetické sadě,
 * částečný výsledek s pokrytím, pokračování jen v neurčených dvojicích, uložení mezi běhy.
 * `MCAD_BIG=1` navíc změří sestavu 422 těles (cíl ≤ 300 s; výsledek vypíše).
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearInterferenceCache, interference } from "../asm-clash";
import { clearPairGapCache, pairGapStats } from "../pair-gap";
import type { CadDoc } from "../types";
import { realKernel } from "../w26drobnosti/real-run";
import { tool } from "./clash-fixture";
import { clashCsv, coverage, coverageText, openOf, staticRows } from "./clash-run";

beforeAll(async () => void (await realKernel()), 60_000);
beforeEach(() => {
  clearInterferenceCache();
  clearPairGapCache();
});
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

  it.runIf(process.env.MCAD_BIG === "1")("měření: 422 těles", async () => {
    const d = tool(33, 33, Number(process.env.MCAD_BIG_HOLES ?? 92));
    d.components = d.components!.slice(0, 422);
    for (const full of process.env.MCAD_BIG_FULL === "1" ? [false, true] : [false]) {
      clearInterferenceCache();
      const t0 = Date.now();
      const r = await interference(d, 1e-3, { full });
      const { open: _o, fresh: _f, ...st } = r.stats;
      console.log(JSON.stringify({ full, s: (Date.now() - t0) / 1000, n: r.length, ...st, coverage: coverageText(r.stats), gap: pairGapStats }));
      expect(openOf(r.stats)).toBe(0);
    }
  }, 1_800_000);
});
