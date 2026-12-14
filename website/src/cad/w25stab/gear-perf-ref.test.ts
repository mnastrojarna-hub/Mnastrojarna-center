/** Vlna 25 kolo 14 (stab, bod 2): posouzení výkonu kol – 2× zpomalení každého případu padne, šum zátěže ne. */
import { describe, expect, it } from "vitest";
import { GEAR_PERF_REF, judgePerf, PERF_FACTOR, perfBudget } from "./gear-perf-ref";

describe("rozpočty výkonu kol jako poměr k referenci", () => {
  const keys = Object.keys(GEAR_PERF_REF);
  it("každý případ: šum zátěže 0,73–1,35 reference projde, 2× zpomalení kdekoli v tomto pásmu ≥ 0,75 padne", () => {
    for (const key of keys) {
      const ref = GEAR_PERF_REF[key];
      const budget = perfBudget(key, Infinity);
      expect(budget).toBeCloseTo(PERF_FACTOR * ref, 9);
      for (const f of [0.73, 0.9, 1, 1.2, 1.35]) expect(judgePerf(key, f * ref, budget, 1).ok, `${key} ×${f}`).toBe(true);
      for (const f of [0.76, 0.9, 1, 1.2, 1.35]) expect(judgePerf(key, 2 * f * ref, budget, 2).ok, `${key} 2×${f}`).toBe(true);
      expect(judgePerf(key, 2 * ref, budget, 1).ok, `${key} 2× v běžném běhu`).toBe(false);
    }
  });
  it("zastaralá reference (kód ≥ 2× rychlejší) padne, mírně rychlejší běh jen varuje", () => {
    const key = keys[0];
    const ref = GEAR_PERF_REF[key];
    const budget = perfBudget(key, Infinity);
    expect(judgePerf(key, 0.45 * ref, budget, 1)).toMatchObject({ ok: false });
    expect(judgePerf(key, 0.7 * ref, budget, 1)).toMatchObject({ ok: true, loose: true });
    expect(() => perfBudget("neznámý případ", 1)).toThrow(/nemá referenci/);
  });
  it("mez ze zadání zůstává horní hranicí", () => {
    const key = keys[0];
    expect(perfBudget(key, 1)).toBe(1);
  });
});
