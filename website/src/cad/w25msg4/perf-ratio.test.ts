/**
 * Vlna 25 kolo 13 (msg4, bod 10): normovaný čas (poměr ke kalibraci ve stejném vlákně, medián) chytí 2× zpomalení
 * a nemění se se zátěží stroje. Umělé zpomalení = 2× TÁŽ práce (škáluje se zátěží stejně jako kalibrace), zátěž =
 * vlákna s nekonečnou smyčkou na všech jádrech ve stejném procesu (soupeří o jádra, mezipaměť i frekvenci).
 */
import os from "node:os";
import { Worker } from "node:worker_threads";
import { describe, expect, it } from "vitest";
import { gearProfile, gearValidate } from "../gears";
import { CALIB_REF_MS, calibrationWork, median } from "../w25mcpx/perf-budget";
import { interleavedText, measureInterleaved, type Interleaved } from "../w25stab/perf-interleave";
import { measureRatio } from "./perf-ratio";

const times = (k: number, fn: () => unknown) => () => {
  for (let i = 0; i < k; i++) fn();
};
const hypoid = () => {
  gearValidate("gear.hypoid", {});
  gearProfile("gear.hypoid", {});
};

/** zátěž: `n` vláken s nekonečnou CPU smyčkou; vrátí funkci, která je ukončí */
async function burn(n: number): Promise<() => Promise<void>> {
  const ws = Array.from({ length: n }, () => new Worker("let x=0; for(;;){ x = Math.sqrt(x + Math.random()); }", { eval: true }));
  await new Promise((r) => setTimeout(r, 200));
  return async () => {
    await Promise.all(ws.map((w) => w.terminate()));
  };
}

describe("perf-ratio: normovaný čas nezávislý na zátěži", () => {
  // kolo 14 (stab): normální a zpomalená práce se měří PROKLÁDANĚ v týchž kolech (w25stab/perf-interleave.ts) – dřív dva
  // samostatné bloky po sobě a změna zátěže mezi nimi dala ve vitest2 poměr 1,69 < 1,7 (nestabilní test, ne regrese)
  it("kalibrační práce 1× s rozpočtem 1,5× projde, 2× zpomalená padne (bez stropu a bez násobení zátěží)", () => {
    const budget = 1.5 * CALIB_REF_MS;
    const m = measureInterleaved([calibrationWork, times(2, calibrationWork)], { n: 21 });
    const info = interleavedText(["1×", "2×"], m);
    expect(measureRatio(calibrationWork, budget, { n: 21 }).ok, info).toBe(true);
    expect(m.norm[0], info).toBeLessThan(budget);
    expect(m.norm[1], info).toBeGreaterThanOrEqual(budget);
    expect(m.rel[1], info).toBeGreaterThan(1.7);
  }, 30_000);

  it("skutečný výpočet ozubení (hypoid): 2× zpomalení zvýší normovaný čas 1,7–2,4× a mez 1,5× normálu ho chytí", () => {
    const m = measureInterleaved([hypoid, hypoid, times(2, hypoid)], { n: 21 });
    const [normal, again, slowed] = m.norm;
    const budget = 1.5 * normal; // kód přesně na hraně: rozpočet o polovinu nad dnešním stavem
    const info = interleavedText(["hypoid", "znovu", "2×"], m);
    expect(again, info).toBeLessThan(budget);
    expect(Math.abs(m.rel[1] - 1), info).toBeLessThan(0.15);
    expect(slowed, info).toBeGreaterThanOrEqual(budget);
    expect(m.rel[2], info).toBeGreaterThan(1.7);
    expect(m.rel[2], info).toBeLessThan(2.4);
    // táž mez přes měřicí funkci testů výkonu (perf-ratio.ts)
    expect(measureRatio(hypoid, budget, { n: 15 }).ok, info).toBe(true);
  }, 60_000);

  it("zátěž všech jader (vlákna se smyčkou) nezmění normovaný čas o víc než 25 %, 2× zpomalení pod zátěží padne", async () => {
    // kolo 14: klid a zátěž se střídají 2× (zátěž stroje od ostatních testů se mezitím mění) – srovnávají se mediány fází
    const quiet: Interleaved[] = [];
    const loaded: Interleaved[] = [];
    for (let c = 0; c < 2; c++) {
      quiet.push(measureInterleaved([hypoid, times(2, hypoid)], { n: 9 }));
      const stop = await burn(Math.max(2, os.cpus().length));
      try {
        loaded.push(measureInterleaved([hypoid, times(2, hypoid)], { n: 9 }));
      } finally {
        await stop();
      }
    }
    const q = median(quiet.map((m) => m.norm[0]));
    const l = median(loaded.map((m) => m.norm[0]));
    const ls = median(loaded.map((m) => m.norm[1]));
    const budget = 1.5 * q;
    const info = `klid ${quiet.map((m) => interleavedText(["1×", "2×"], m)).join(" ; ")} || zátěž ${loaded.map((m) => interleavedText(["1×", "2×"], m)).join(" ; ")}`;
    console.info(`perf-ratio ${info}`);
    expect(Math.abs(l / q - 1), info).toBeLessThan(0.25);
    expect(l, info).toBeLessThan(budget);
    expect(ls, info).toBeGreaterThanOrEqual(budget);
  }, 120_000);
});
