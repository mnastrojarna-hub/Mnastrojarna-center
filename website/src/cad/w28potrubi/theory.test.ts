/** SI28-15: ověření potrubí a válce proti přesným vzorcům, Moodyho diagramu a příkladům z učebnice (Çengel, Cimbala: Fluid Mechanics). */
import { describe, expect, it } from "vitest";
import { solveCylinder } from "./cylinder";
import { fluidOf, oilNu, PATM, waterMu, waterPv, waterRho } from "./fluid";
import { colebrook, friction, solvePipe, type PipeIn, type Section } from "./flow";

const sec = (d: number, l: number, o: Partial<Section> = {}): Section => ({ d: d / 1000, l, rise: 0, fittings: [], ...o });
const off = (got: number, want: number) => Math.abs(got / want - 1);

describe("vlastnosti látek", () => {
  it("voda: hustota, viskozita a tlak par podle tabulek IAPWS", () => {
    // t, ρ, μ [mPa·s], pv [kPa]
    for (const [t, rho, mu, pv] of [[0.01, 999.84, 1.7918, 0.6117], [20, 998.21, 1.0016, 2.3392], [40, 992.22, 0.6527, 7.3849], [60, 983.2, 0.466, 19.946], [80, 971.79, 0.354, 47.414], [100, 958.37, 0.2817, 101.42]]) {
      expect(off(waterRho(t), rho), `ρ ${t}`).toBeLessThan(2e-4);
      expect(off(waterMu(t) * 1000, mu), `μ ${t}`).toBeLessThan(5e-3);
      expect(off(waterPv(t) / 1000, pv), `pv ${t}`).toBeLessThan(2e-3);
    }
  });
  it("olej: při 40 °C přesně třída ISO VG, při 100 °C hodnota pro index 100; vzduch jako ideální plyn", () => {
    for (const vg of [10, 32, 46, 68, 460]) expect(oilNu(vg, 40)).toBeCloseTo(vg, 6);
    expect(oilNu(46, 100)).toBeCloseTo(6.8, 6);
    expect(oilNu(46, 20)).toBeGreaterThan(110);
    expect(oilNu(46, 20)).toBeLessThan(140);
    const a = fluidOf({ kind: "air", t: 20 });
    expect(off(a.rho, 1.2041)).toBeLessThan(1e-3);
    expect(off(a.mu, 1.813e-5)).toBeLessThan(5e-3);
    expect(() => fluidOf({ kind: "water", t: 150 })).toThrow(/od 0 do 100/);
    expect(() => fluidOf({ kind: "oil", vg: 47 })).toThrow(/ISO VG 47/);
  });
});

describe("Moodyho diagram", () => {
  it("laminární tok 64/Re", () => {
    for (const re of [10, 500, 2000]) expect(friction(re, 0.01).f).toBe(64 / re);
  });
  it("Colebrook splňuje svou rovnici na 1e−12 a plně drsný tok odpovídá von Kármánovi", () => {
    for (const re of [4e3, 1e5, 1e6, 1e8]) for (const rel of [0, 1e-5, 1e-3, 0.05]) {
      const x = 1 / Math.sqrt(colebrook(re, rel));
      expect(Math.abs(x + 2 * Math.log10(rel / 3.7 + (2.51 * x) / re)), `${re} ${rel}`).toBeLessThan(1e-12);
    }
    expect(off(colebrook(1e12, 1e-3), (2 * Math.log10(3.7 / 1e-3)) ** -2)).toBeLessThan(1e-6);
  });
  it("hodnoty odečtené z tabulky k Moodyho diagramu při Re = 10⁶", () => {
    for (const [rel, f] of [[0, 0.0116], [1e-5, 0.0119], [1e-4, 0.0134], [5e-4, 0.0172], [1e-3, 0.0199], [5e-3, 0.0305], [0.01, 0.038], [0.05, 0.0716]]) expect(off(colebrook(1e6, rel), f), `ε/D ${rel}`).toBeLessThan(0.006);
  });
});

describe("potrubí", () => {
  const oil = { kind: "liquid" as const, rho: 888, mu: 0.8 };
  it("laminární tok: Hagen–Poiseuille Δp = 128 μLQ/πd⁴ a zpětně průtok", () => {
    const q = (Math.PI * 648_000 * 0.05 ** 4) / (128 * 0.8 * 40);
    const r = solvePipe({ fluid: oil, sections: [sec(50, 40)], drop: 648_000 });
    expect(off(r.q, q)).toBeLessThan(1e-9);
    expect(r.sections[0].regime).toBe("laminar");
    expect(solvePipe({ fluid: oil, sections: [sec(50, 40)], q: { v: q } }).loss / 648_000).toBeCloseTo(1, 9);
  });
  it("turbulentní tok vody v nerezové trubce (učebnice, příklad 8–3): λ 0,0174 a Δp 81,4 kPa", () => {
    // 2 palce × 200 ft, 0,2 ft³/s, ρ 62,36 lbm/ft³, μ 7,536e−4 lbm/(ft·s), ε 7e−6 ft
    const ft = 0.3048;
    const r = solvePipe({ fluid: { kind: "liquid", rho: 62.36 * 16.018463, mu: 7.536e-4 * 1.4881639 }, sections: [sec((2 / 12) * ft * 1000, 200 * ft, { eps: 7e-6 * ft })], q: { v: 0.2 * ft ** 3 } });
    expect(off(r.sections[0].re, 126_400)).toBeLessThan(0.002);
    expect(off(r.sections[0].f, 0.0174)).toBeLessThan(0.005);
    expect(off(r.loss, 1700 * 47.880259)).toBeLessThan(0.005);
    expect(off(r.loss * r.q, 461)).toBeLessThan(0.005);
  });
  it("místní ztráty: ΣK·ρv²/2, náhlé rozšíření (Borda) a zúžení, Kv ventilu", () => {
    const r = solvePipe({ fluid: { kind: "liquid", rho: 1000, mu: 1e-3 }, v: 2, sections: [sec(50, 0, { fittings: [{ id: "elbow", n: 2 }, { id: "globe", n: 1 }] })] });
    expect(r.local).toBeCloseTo(10.6 * 2000, 6);
    const w = solvePipe({ fluid: { kind: "liquid", rho: 1000, mu: 1e-3 }, v: 4, sections: [sec(25, 0), sec(50, 0)] });
    expect(w.local).toBeCloseTo((1000 * (4 - 1) ** 2) / 2, 6);
    const z = solvePipe({ fluid: { kind: "liquid", rho: 1000, mu: 1e-3 }, v: 1, sections: [sec(50, 0), sec(25, 0)] });
    expect(z.local).toBeCloseTo(0.5 * (1 - 0.25) * 8000, 6);
    // tlak na rozšíření stoupne podle Bernoulliho minus ztráta
    expect(w.total).toBeCloseTo(4500 - (1000 * (16 - 1)) / 2, 6);
    const kv = solvePipe({ fluid: { kind: "liquid", rho: 1000, mu: 1e-3 }, q: { v: 10 / 3600 }, sections: [sec(40, 0, { fittings: [{ id: "Kv", n: 1, v: 10 }] })] });
    expect(kv.local).toBeCloseTo(1e5, 4);
  });
  it("čerpadlo: výška, výkon a NPSH podle Bernoulliho", () => {
    const c: PipeIn = { fluid: { kind: "water", t: 20 }, q: { v: 0.005 }, sections: [sec(80, 0, { suction: true, rise: 3, fittings: [{ id: "K", n: 1, v: 2 }] }), sec(50, 0, { rise: 12, fittings: [{ id: "K", n: 1, v: 5 }, { id: "exit", n: 1 }] })], pump: { eta: 0.7, npsh: 3 } };
    const r = solvePipe(c);
    const rho = waterRho(20);
    const [v1, v2] = [0.005 / (Math.PI * 0.04 ** 2), 0.005 / (Math.PI * 0.025 ** 2)];
    const H = 15 + (2 * v1 ** 2 + 6 * v2 ** 2) / (2 * 9.80665);
    expect(r.pump!.head).toBeCloseTo(H, 9);
    expect(r.pump!.shaft).toBeCloseTo((rho * 9.80665 * H * 0.005) / 0.7, 6);
    expect(r.pump!.npsha).toBeCloseTo((PATM - waterPv(20)) / (rho * 9.80665) - 3 - (2 * v1 ** 2) / (2 * 9.80665), 9);
    expect(r.checks.find((x) => x.id === "npsh")?.state).toBe("ok");
    expect(solvePipe({ ...c, sections: [{ ...c.sections[0], rise: 7 }, c.sections[1]] }).checks.find((x) => x.id === "npsh")?.state).toBe("bad");
    // za čerpadlem na konci volného výtoku je 0 bar
    expect(r.sections[1].p).toBeCloseTo(0, 6);
  });
  it("vzduch: izotermický vzorec p₁² − p₂² a shoda s nestlačitelným při malé ztrátě", () => {
    const r = solvePipe({ fluid: { kind: "air", t: 20 }, pin: 6e5, q: { v: 5000 / 60_000, normal: true }, sections: [sec(25, 100, { eps: 1e-4 })] });
    const [p1, p2] = [6e5 + PATM, r.sections[0].p! + PATM];
    const g = r.m / (Math.PI * 0.0125 ** 2);
    const RT = 287.05 * 293.15;
    expect((p1 ** 2 - p2 ** 2) / (g * g * RT * ((r.sections[0].f * 100) / 0.025 + 2 * Math.log(p1 / p2)))).toBeCloseTo(1, 9);
    expect(r.m).toBeCloseTo((5000 / 60_000) * (PATM / (287.05 * 273.15)), 9);
    const s = solvePipe({ fluid: { kind: "air", t: 20 }, pin: 6e5, v: 5, sections: [sec(50, 10)] });
    const rho = p1 / RT;
    expect(off(s.loss, (s.sections[0].f * 200 * rho * 25) / 2)).toBeLessThan(1e-3);
    expect(() => solvePipe({ fluid: { kind: "air" }, pin: 1e5, q: { v: 1 }, sections: [sec(10, 100)] })).toThrow(/neprojde/);
    expect(solvePipe({ fluid: { kind: "air" }, pin: 6e5, v: 110, sections: [sec(25, 1)] }).checks.some((c) => c.id === "gas" && c.state === "bad")).toBe(true);
  });
  it("odpařování, doplněné hodnoty a chybějící údaje program přizná", () => {
    const r = solvePipe({ fluid: { kind: "water" }, v: 1, pin: 0, sections: [sec(20, 1, { rise: 11 })] });
    expect(r.checks.find((c) => c.id === "vapour")?.state).toBe("bad");
    expect(r.notes.join(" ")).toMatch(/teplota nezadána/);
    expect(r.notes.join(" ")).toMatch(/drsnost nezadána/);
    expect(() => solvePipe({ fluid: { kind: "air" }, v: 1, sections: [sec(20, 1)] })).toThrow(/tlak 6 bar/);
    expect(() => solvePipe({ fluid: { kind: "water" }, drop: 1e4, sections: [sec(20, 1, { rise: 5 })] })).toThrow(/nic nepoteče/);
    expect(solvePipe({ fluid: { kind: "water", t: 20 }, q: { v: 3 * Math.PI * 1e-6 * 15 }, sections: [sec(60, 1)] }).checks.some((c) => c.id === "regime")).toBe(true);
  });
});

describe("hydraulický válec", () => {
  it("63/36 při 160 bar: 49,88 kN a 33,59 kN (F = p·A), rychlost a výkon", () => {
    const r = solveCylinder({ D: 0.063, d: 0.036, p: 160e5, q: 40 / 60_000, stroke: 0.4, back: 0, eta: 1 });
    expect(off(r.out.force, 49_876)).toBeLessThan(1e-4);
    expect(off(r.in.force, 33_590)).toBeLessThan(1e-3);
    expect(r.out.v).toBeCloseTo(40 / 60_000 / (Math.PI * 0.0315 ** 2), 12);
    expect(r.out.time).toBeCloseTo(0.4 / r.out.v!, 12);
    expect(r.hydraulic).toBeCloseTo((40 / 60_000) * 160e5, 6);
    expect(r.out.power).toBeCloseTo(r.hydraulic!, 6);
    expect(r.out.back! / r.q!).toBeCloseTo(1 - (36 / 63) ** 2, 9);
    const n = solveCylinder({ D: 0.063, d: 0.036, p: 100e5, need: { f: 40_000, pull: false } });
    expect(n.checks[0].state).toBe("bad");
    expect(n.needP! / 1e5).toBeCloseTo(128.3, 1);
  });
});
