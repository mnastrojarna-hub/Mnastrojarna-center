/**
 * Vlna 25 kolo 12 (mcpx): výkonová mez z mediánu a kalibrace (perf-budget.ts) unese zátěž stroje, ale chytí skutečné
 * zpomalení kódu. Umělé zpomalení = víc TÉŽE práce (škáluje se zátěží stejně jako kalibrace), ne čekání na hodiny – tak
 * vlastnost platí na klidném i zatíženém stroji.
 */
import { describe, expect, it } from "vitest";
import { gearProfile, gearValidate } from "../gears";
import { calibrationWork, CALIB_REF_MS, MAX_LOAD, measureAgainstBudget, median, perfText } from "./perf-budget";

const times = (k: number, fn: () => unknown) => () => {
  for (let i = 0; i < k; i++) fn();
};

describe("perf-budget: medián + kalibrace", () => {
  it("medián nepohne ojedinělý výpadek, trvalé zpomalení ano", () => {
    expect(median([1, 1, 1, 1, 50])).toBe(1);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([3, 3, 3, 3, 3])).toBe(3);
  });

  it("práce = 1× kalibrace s rozpočtem 2× kalibrace projde; 3× kalibrace (umělé zpomalení) padne – nezávisle na zátěži", () => {
    const budget = 2 * CALIB_REF_MS;
    const ok = measureAgainstBudget(calibrationWork, budget, { n: 21 });
    const slow = measureAgainstBudget(times(3, calibrationWork), budget, { n: 21 });
    expect(ok.ok, perfText("1×", ok)).toBe(true);
    // pod extrémní zátěží (> MAX_LOAD) mez už neroste – zpomalený kód tím spíš padne
    expect(slow.ok, perfText("3×", slow)).toBe(false);
  });

  it("mez roste se zátěží stroje jen do stropu MAX_LOAD", () => {
    const tiny = measureAgainstBudget(() => undefined, 5, { n: 5, calibRefMs: 1e-6 }); // „zátěž“ obrovská → strop
    expect(tiny.limit).toBe(5 * MAX_LOAD);
    const fast = measureAgainstBudget(() => undefined, 5, { n: 5, calibRefMs: 1e6 }); // rychlejší stroj → rozpočet beze změny
    expect(fast.limit).toBe(5);
  });

  it("skutečný výpočet ozubení (hypoid): běžně pod 3 ms, uměle 5× zpomalený pod stejnou mezí padne", () => {
    const work = () => {
      gearValidate("gear.hypoid", {});
      gearProfile("gear.hypoid", {});
    };
    // výpočet trvá na klidném stroji asi 1,1 ms: mez 5 ms by pětinásobné zpomalení jen tak tak pustila (5,75 < 5,79)
    const normal = measureAgainstBudget(work, 3);
    const slowed = measureAgainstBudget(times(5, work), 3);
    expect(normal.ok, perfText("hypoid", normal)).toBe(true);
    expect(slowed.ok, perfText("hypoid 5×", slowed)).toBe(false);
  });
});
