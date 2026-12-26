/** Vlna 27, VS27-01: uměle vyvolaná příčina sekání se určí správně a bez planých poplachů. */
import { describe, expect, it } from "vitest";
import { helpFor, SlowWatch, type MotionFrame } from "./slow-cause";

const run = (n: number, f: Partial<MotionFrame> | ((i: number) => Partial<MotionFrame>), w = new SlowWatch()) => {
  for (let i = 0; i < n; i++) {
    const r = w.frame({ dt: 16, draw: 2, script: 0, busy: false, ...(typeof f === "function" ? f(i) : f) });
    if (r) return r;
  }
  return null;
};

describe("rozpoznání příčiny", () => {
  it("grafika: snímky dlouhé, stránka sama skoro nepracuje (i když to prohlížeč neumí změřit)", () => {
    expect(run(100, { dt: 120, script: 6 })).toBe("graphics");
    expect(run(100, { dt: 120, draw: 90, script: null })).toBe("graphics");
  });
  it("výpočet: práce stránky, nebo běžící výpočet v jádře", () => {
    expect(run(100, { dt: 120, script: 95 })).toBe("compute");
    expect(run(100, { dt: 120, busy: true })).toBe("compute");
  });
  it("paměť: díly bez místa hned, zaplnění až když trvá", () => {
    const w = new SlowWatch();
    expect(w.memory({ fill: 0.4, held: 12 })).toBe("memory");
    expect([0.9, 0.9, 0.5, 0.9, 0.9].map((fill) => w.memory({ fill, held: 0 }))).toEqual([null, null, null, null, null]);
    expect(w.memory({ fill: 0.9, held: 0 })).toBe("memory");
    expect(w.memory({ fill: null, held: 0 })).toBeNull();
  });
  it("bez planých poplachů: plynulý pohyb, jednotlivé záseky, krátké otočení, 25 snímků za sekundu", () => {
    expect(run(2000, {})).toBeNull();
    expect(run(2000, (i) => (i % 40 === 0 ? { dt: 400 } : {}))).toBeNull();
    expect(run(15, { dt: 120 })).toBeNull();
    expect(run(2000, { dt: 40 })).toBeNull();
    expect(run(4, { dt: 5000 })).toBeNull();
  });
  it("skončil-li výpočet v půlce, rozhodne převaha", () => {
    expect(run(100, (i) => ({ dt: 120, busy: i < 5 }))).toBe("graphics");
  });
});

it("nabízí se jen to, co na příčinu platí – uložení na disk otáčení nezrychlí", () => {
  const s = { motion: false, std: 5, focus: true, disk: false, busy: false };
  expect(helpFor("graphics", s)).toEqual(["motion", "std", "focus"]);
  expect(helpFor("graphics", { ...s, motion: true, std: 0, focus: false })).toEqual([]);
  expect(helpFor("memory", s)).toEqual(["disk", "std", "focus"]);
  expect(helpFor("compute", s)).toEqual([]);
  expect(helpFor("compute", { ...s, busy: true })).toEqual(["cancel"]);
});
