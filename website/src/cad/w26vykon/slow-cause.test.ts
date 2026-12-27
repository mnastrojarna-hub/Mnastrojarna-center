/** Vlna 27, VS27-01: uměle vyvolaná příčina sekání se určí správně a bez planých poplachů. */
import { describe, expect, it } from "vitest";
import { helpFor, ScriptClock, SlowWatch, type MotionFrame, type SlowCause } from "./slow-cause";

const run = (n: number, f: Partial<MotionFrame> | ((i: number) => Partial<MotionFrame>), w = new SlowWatch()) => {
  for (let i = 0; i < n; i++) {
    const r = w.frame({ dt: 16, draw: 2, script: 0, busy: false, ...(typeof f === "function" ? f(i) : f) });
    if (r) return r;
  }
  return null;
};

describe("rozpoznání příčiny", () => {
  it("grafika: snímky dlouhé, stránka sama skoro nepracuje", () => {
    expect(run(100, { dt: 120, script: 6 })).toBe("graphics");
  });
  it("prohlížeč práci stránky neměří (Safari, Firefox): grafika se netvrdí, běžící výpočet a paměť ano", () => {
    expect(run(200, { dt: 120, draw: 90, script: null })).toBeNull();
    expect(run(200, { dt: 120, script: null, busy: true })).toBe("compute");
    expect(new SlowWatch().memory({ fill: null, held: 3 })).toBe("memory");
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
  // naměřeno na jednom jádru bez grafické karty: stránka brzdí 249 ms v každém snímku, zbytek je kreslení procesorem.
  // Hlášení o práci stránky chodí pozdě, takže u posledních snímků chybělo – vyšlo 45 % a program nabídl pomoc s grafikou.
  const DT = [388, 384, 392, 389, 420, 395, 395, 468, 390, 389, 435, 392, 423, 428, 432, 384, 376];
  it("příčiny se mísí a převaha není jasná: nic se neříká", () => {
    const w = new SlowWatch();
    const r = [[405, 248], [388, 249], [384, 249], [392, 248], [389, 255], [420, 0], [395, 0], [395, 246]].map(([dt, script]) => w.frame({ dt, draw: 2, script, busy: false })).filter(Boolean);
    expect(r).toEqual([]);
    expect(w.last!.own).toBeGreaterThan(0.35);
    expect(w.last!.own).toBeLessThan(0.5);
  });
  it.each([1, 3, 5])("hlášení o práci stránky zpožděné o %i snímků se přiřadí ke správnému snímku", (late) => {
    const verdict = (script: number) => {
      const c = new ScriptClock();
      const w = new SlowWatch();
      const out: (SlowCause | null)[] = [];
      const ends: number[] = [];
      let t = 1000;
      for (const dt of [...DT, ...DT]) {
        const i = ends.push((t += dt)) - 1 - late;
        if (i >= 0) c.report(ends[i], [{ startTime: ends[i] - script - 20, duration: script }]);
        for (const f of c.push({ end: t, dt, draw: 2, busy: false })) out.push(w.frame(f));
      }
      return [...new Set(out.filter(Boolean))];
    };
    expect(verdict(249)).toEqual(["compute"]);
    expect(verdict(30)).toEqual(["graphics"]);
  });
  it("prohlížeč práci stránky nehlásí (kratší než 50 ms): snímek nečeká donekonečna", () => {
    const c = new ScriptClock();
    const w = new SlowWatch();
    const r = Array.from({ length: 120 }, (_, i) => c.push({ end: i * 80, dt: 80, draw: 1, busy: false }).map((f) => w.frame(f))).flat();
    expect(r.filter(Boolean)[0]).toBe("graphics");
  });
  it("snímky přes sekundu a hlášení o několik snímků později (brána 52073605753): práce stránky se nepočítá jako nula", () => {
    for (const late of [3, 5]) {
      const c = new ScriptClock();
      const w = new SlowWatch();
      const out: (SlowCause | null)[] = [];
      for (let i = 1; i < 40; i++) {
        const end = i * 1115;
        if (i > late) c.report(end - late * 1115, [{ startTime: end - (late + 1) * 1115 + 100, duration: 740 }]);
        for (const f of c.push({ end, dt: 1115, draw: 40, busy: false })) out.push(w.frame(f));
      }
      expect([...new Set(out.filter(Boolean))]).toEqual(["compute"]);
    }
  });
  it("hlášení nepřišlo, ačkoli muselo (dlouhé kreslení): nejisté, ne grafika", () => {
    const c = new ScriptClock();
    const w = new SlowWatch();
    const r = Array.from({ length: 120 }, (_, i) => c.push({ end: i * 300, dt: 300, draw: 90, busy: false }).map((f) => w.frame(f))).flat();
    expect(r.filter(Boolean)).toEqual([]);
  });
  it("velmi pomalý stroj (snímky 0,6 až 2 s): rozhodne se, i když se do 3 s nevejde dost snímků", () => {
    for (const dt of [600, 900, 2100]) {
      expect(run(6, { dt, script: dt * 0.66 })).toBe("compute");
      expect(run(6, { dt, script: 20 })).toBe("graphics");
      expect(run(5, { dt, script: 20 })).toBeNull();
      expect(run(60, { dt, script: dt * 0.42 })).toBeNull();
    }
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
