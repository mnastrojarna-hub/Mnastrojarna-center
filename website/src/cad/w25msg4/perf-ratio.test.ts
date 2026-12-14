/**
 * Vlna 25 kolo 13 (msg4, bod 10): normovaný čas (poměr ke kalibraci ve stejném vlákně, medián) chytí 2× zpomalení
 * a nemění se se zátěží stroje. Umělé zpomalení = 2× TÁŽ práce (škáluje se zátěží stejně jako kalibrace), zátěž =
 * vlákna s nekonečnou smyčkou na všech jádrech ve stejném procesu (soupeří o jádra, mezipaměť i frekvenci).
 */
import os from "node:os";
import { Worker } from "node:worker_threads";
import { describe, expect, it } from "vitest";
import { gearProfile, gearValidate } from "../gears";
import { CALIB_REF_MS, calibrationWork } from "../w25mcpx/perf-budget";
import { measureRatio, ratioText } from "./perf-ratio";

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
  it("kalibrační práce 1× s rozpočtem 1,5× projde, 2× zpomalená padne (bez stropu a bez násobení zátěží)", () => {
    const budget = 1.5 * CALIB_REF_MS;
    const ok = measureRatio(calibrationWork, budget, { n: 21 });
    const slow = measureRatio(times(2, calibrationWork), budget, { n: 21 });
    expect(ok.ok, ratioText("1×", ok)).toBe(true);
    expect(slow.ok, ratioText("2×", slow)).toBe(false);
    expect(slow.ratio / ok.ratio, `${ratioText("1×", ok)} | ${ratioText("2×", slow)}`).toBeGreaterThan(1.7);
  }, 30_000);

  it("skutečný výpočet ozubení (hypoid): 2× zpomalení zvýší normovaný čas 1,7–2,4× a mez 1,5× normálu ho chytí", () => {
    const normal = measureRatio(hypoid, Infinity, { n: 21 });
    const budget = 1.5 * normal.norm; // kód přesně na hraně: rozpočet o polovinu nad dnešním stavem
    const again = measureRatio(hypoid, budget, { n: 21 });
    const slowed = measureRatio(times(2, hypoid), budget, { n: 21 });
    const info = `${ratioText("hypoid", normal)} | ${ratioText("znovu", again)} | ${ratioText("2×", slowed)}`;
    expect(again.ok, info).toBe(true);
    expect(slowed.ok, info).toBe(false);
    expect(slowed.ratio / normal.ratio, info).toBeGreaterThan(1.7);
    expect(slowed.ratio / normal.ratio, info).toBeLessThan(2.4);
  }, 30_000);

  it("zátěž všech jader (vlákna se smyčkou) nezmění normovaný čas o víc než 25 %, 2× zpomalení pod zátěží padne", async () => {
    const quiet = measureRatio(hypoid, Infinity, { n: 15 });
    const budget = 1.5 * quiet.norm;
    const stop = await burn(Math.max(2, os.cpus().length));
    try {
      const loaded = measureRatio(hypoid, budget, { n: 15 });
      const slowLoaded = measureRatio(times(2, hypoid), budget, { n: 15 });
      const info = `${ratioText("klid", quiet)} | ${ratioText("zátěž", loaded)} | ${ratioText("zátěž 2×", slowLoaded)}`;
      console.info(`perf-ratio ${info}`);
      expect(Math.abs(loaded.ratio / quiet.ratio - 1), info).toBeLessThan(0.25);
      expect(loaded.ok, info).toBe(true);
      expect(slowLoaded.ok, info).toBe(false);
    } finally {
      await stop();
    }
  }, 60_000);
});
