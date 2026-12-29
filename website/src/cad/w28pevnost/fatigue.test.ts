import { describe, expect, it } from "vitest";
import { fatigueOf } from "./fatigue";
import { mechOf } from "./material";

describe("únava a materiál", () => {
  it("mez únavy a počet cyklů jako ruční výpočet podle Shigleyho", () => {
    const m = mechOf({ materialName: "42CrMo4" })!;
    expect([m.E, m.re, m.rm]).toEqual([210_000, 650, 900]);
    // 0,5·900 = 450; povrch 4,51·900^−0,265 = 0,7437; velikost Ø32: 1,24·32^−0,107 = 0,8558; spolehlivost 0,814
    const f = fatigueOf(m, { stress: 400, load: "reversed", tension: true, surface: "machined", size: 32 })!;
    expect(f.limit).toBeCloseTo(450 * 0.7437 * 0.8558 * 0.814, 0);
    // přímka: (400/810) mezi 10³ a 10⁶ cyklů
    const b = Math.log10(810 / f.limit) / 3;
    expect(f.cycles).toBeCloseTo(1000 * (810 / 400) ** (1 / b), -1);
    expect(f.cycles).toBeGreaterThan(5e3);
    expect(f.cycles).toBeLessThan(1e5);
  });
  it("Goodman: míjivé napětí, tlak bez vlivu středního napětí, trvalá pevnost", () => {
    const m = { rm: 600, fatigue: { k: 0.5, cap: 700, n: 1e6, endless: true } };
    const i = { stress: 200, load: "pulsating", tension: true, surface: "polished", size: 5 } as const;
    const f = fatigueOf(m, i)!;
    expect(f.safety).toBeCloseTo(1 / (100 / f.limit + 100 / 600), 6);
    expect(f.cycles).toBe(Infinity);
    expect(fatigueOf(m, { ...i, tension: false })!.safety).toBeCloseTo(f.limit / 100, 6);
  });
  it("neznámé označení meze nevymýšlí; dřevo a neznámý materiál se nepočítá", () => {
    expect(mechOf({ materialName: "ocel" })).toMatchObject({ E: 210_000, re: undefined, rm: undefined });
    expect(mechOf({ materialName: "dub", material: "dub" })).toBeNull();
    expect(mechOf({ materialName: "Hardox 400" })).toBeNull();
    expect(mechOf({ materialName: "ocel" }, { re: 355, rm: 510 })).toMatchObject({ re: 355, rm: 510 });
    expect(mechOf({ materialName: "EN-GJL-250" })).toMatchObject({ brittle: true, rm: 250, E: 110_000 });
    expect(mechOf({ materialName: "Ti-6Al-4V" })).toMatchObject({ E: 114_000, re: 828 });
    expect(mechOf({ materialName: "Inconel 718" })).toMatchObject({ re: 1034, rm: 1275 });
    expect(mechOf({ materialName: "EN AW-6082 T6" })).toMatchObject({ E: 70_000, re: 250, rm: 295 });
  });
});
