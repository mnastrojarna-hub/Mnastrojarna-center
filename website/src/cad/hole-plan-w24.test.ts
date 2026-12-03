/**
 * Q-U08 (vlna 24): šroub do stupňovité díry – klik na zahloubení Ø8 (průvrt Ø4,5) dřív vložil M6×12 (velikost podle kliknutého
 * válce). Teď: velikost podle průvrtu, hlava dosedá na dno zahloubení, kontrola průměru a hloubky zahloubení pro hlavu ISO 4762.
 */
import { describe, expect, it } from "vitest";
import { holePlan, type HoleCyl } from "./assembly";

const cyl = (face: number, d: number, t0: number, t1: number, flip = false): HoleCyl => ({ face, radius: d / 2, origin: [10, 20, 0], normal: flip ? [0, 0, -1] : [0, 0, 1], extent: flip ? [-t1, -t0] : [t0, t1] });

describe("šroub do díry – stupňovitá díra (Q-U08)", () => {
  it("klik na zahloubení Ø8 nad průvrtem Ø4,5 → M4, hlava na dně zahloubení, bez podložky, bez problémů", () => {
    const bore = cyl(3, 4.5, 0, 6);
    const cb = cyl(5, 8, 6, 10);
    const p = holePlan(cb, [bore, cb, cyl(7, 20, -5, 0)], [10, 24, 9]);
    expect(p.stack.size).toBe("M4");
    expect(p.bore.face).toBe(3);
    expect(p.cbore).toEqual({ d: 8, depth: 4 });
    expect(p.head[2]).toBeCloseTo(6, 9);
    expect(p.bottom[2]).toBeCloseTo(0, 9);
    expect(p.stack.washer).toBeNull();
    expect(p.issues).toEqual([]);
  });
  it("opačně orientovaná osa zahloubení i průvrtu dá totéž", () => {
    const p = holePlan(cyl(5, 8, 6, 10, true), [cyl(3, 4.5, 0, 6)], null);
    expect(p.stack.size).toBe("M4");
    expect(p.head[2]).toBeCloseTo(6, 9);
  });
  it("mělké nebo úzké zahloubení: hlava se nevejde – problém v návrhu", () => {
    expect(holePlan(cyl(5, 8, 6, 9), [cyl(3, 4.5, 0, 6)], null).issues.join(" ")).toMatch(/přečnívá/);
    expect(holePlan(cyl(5, 6.5, 6, 10), [cyl(3, 4.5, 0, 6)], null).issues.join(" ")).toMatch(/nevejde/);
  });
  it("hladká díra Ø6,6: M6, hlava na konci blíž kliknutí (beze změny)", () => {
    const p = holePlan(cyl(2, 6.6, 0, 10), [cyl(9, 6.6, 0, 10, false)], [10, 23.3, 1]);
    expect(p.stack.size).toBe("M6");
    expect(p.cbore).toBeNull();
    expect(p.head[2]).toBeCloseTo(0, 9);
  });
});
