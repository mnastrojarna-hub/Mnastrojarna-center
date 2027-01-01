/** Vlna 28, SI28-08 – točivé stroje proti publikovaným měřením, nezávislým vzorcům a limitám. Vlastní výstup jako vzor neslouží. */
import { describe, expect, it } from "vitest";
import { propeller, ducted, type Blades, type Medium } from "./blade";
import { FOILS } from "./foil";
import { isa, RAD } from "./gas";

const sea = isa(0);
const AIR: Medium = { rho: 1.225, mu: 1.79e-5, a: 340.3 };
/** vrtule NR640, 9 palců, 15°: geometrie a měření UIUC Propeller Data Site, sv. 2 (Deters, Ananda, Selig) */
const NR: readonly (readonly [number, number, number])[] = [[0.3, 0.1061, 32.091], [0.35, 0.1228, 29.631], [0.4, 0.1382, 27.052], [0.45, 0.1489, 24.286], [0.5, 0.1529, 22.047], [0.55, 0.1513, 20.101], [0.6, 0.1469, 18.497], [0.65, 0.1404, 17.14], [0.7, 0.1328, 16.012], [0.75, 0.123, 15], [0.8, 0.1131, 14.193], [0.85, 0.1019, 13.435], [0.9, 0.089, 12.796], [0.95, 0.0753, 12.222], [1, 0.0605, 11.662]];
const R = 0.1143;
const nr = (n = 2, add = 0): Blades => ({ n, R, hub: 0.2 * R, chord: NR.map((p) => [p[0] * R, p[1] * R]), twist: NR.map((p) => [p[0] * R, (p[2] + add) * RAD]), foil: FOILS["clark-y"]() });
const coef = (b: Blades, J: number, rpm: number, m = AIR) => {
  const n = rpm / 60;
  const D = 2 * b.R;
  const d = propeller(b, J * n * D, n * 2 * Math.PI, m);
  const [ct, cp] = [d.T / (m.rho * n ** 2 * D ** 4), d.P / (m.rho * n ** 3 * D ** 5)];
  return { ct, cp, eta: (J * ct) / cp, d };
};
describe("vrtule", () => {
  it("dump", () => {
    
    for (const J of [0.2, 0.3, 0.444, 0.494, 0.549, 0.655]) { const c = coef(nr(), J, 6068); console.log(J, c.ct.toFixed(4), c.cp.toFixed(4), c.eta.toFixed(3)); }
    for (const t of [5, 8, 12]) {
      const b: Blades = { n: 2, R: 1.143, hub: 0.15 * 1.143, chord: [[0, 0.1905]], twist: [[0, t * RAD]], foil: FOILS["0012"]() };
      const om = (1250 * Math.PI) / 30;
      const d = propeller(b, 0, om, AIR);
      console.log(t, d.T / (1.225 * Math.PI * 1.143 ** 2 * (om * 1.143) ** 2), d.Q);
    }
    for (const B of [2, 4]) for (const t of [4, 6, 8, 10, 12]) {
      const b: Blades = { n: B, R: 0.762, hub: 0.17 * 0.762, chord: [[0, 0.0508]], twist: [[0, t * RAD]], foil: FOILS["0012"]() };
      const om = (960 * Math.PI) / 30;
      const d = propeller(b, 0, om, AIR);
      const q = 1.225 * Math.PI * 0.762 ** 2 * (om * 0.762) ** 2;
      console.log(B, t, (d.T / q).toFixed(5), (d.Q / q / 0.762).toFixed(6));
    }
    for (const J of [0, 0.4419, 0.5195, 0.6266]) { const c = coef(nr(3), J, 6053); console.log("3b", J, c.ct.toFixed(4), c.cp.toFixed(4), c.eta.toFixed(3)); }
    expect(sea.a).toBeCloseTo(340.3, 1);
    void ducted;
  });
});
import { radial, type RadIn } from "./radial";
import { axial } from "./axial";
import { turbine } from "./turbine";
import { AIR as air, ARGON, BURNT } from "./gas";
describe("dump2", () => {
  it("rad", () => {
    const g = ARGON();
    const base = { gas: g, T0: 288.17, p0: 101350, n: 15, split: 0, pre: 0, vaned: true };
    const c: [string, RadIn][] = [];
    for (const m of [0.61, 0.69]) c.push([`6in ${m} 2.35/.78 2.30/.765`, { ...base, m, om: 37900 * Math.PI / 30, hub: 0.04719, tip: 0.08961, D2: 0.15179, b2: 0.00551, back: 0, gap: 0.000254, D3: 0.15179 * 1.1, open: 0.86 }]);
    for (const m of [0.23, 0.263]) c.push([`4.25 ${m} ?/.819 1.92/.795 wf.675`, { ...base, m, om: 51176 * Math.PI / 30, hub: 0.0366, tip: 0.066, D2: 0.108, b2: 0.00521, back: 30 * RAD, gap: 0.0002, D3: 0.108 * 1.1 }]);
    for (const m of [0.65, 0.69]) c.push([`6.44 ${m} 2.33/.808 2.28/.80 wf.685`, { ...base, m, om: 37900 * Math.PI / 30, hub: 0.0556, tip: 0.1, D2: 0.164, b2: 0.0079, back: 30 * RAD, gap: 0.00025, D3: 0.164 * 1.1 }]);
    for (const [n, q] of c) { const r = radial(q); console.log(n, "| pr", r.pr.toFixed(3), "eta", r.eta.toFixed(3), "rotor", r.prRotor.toFixed(3), r.etaRotor.toFixed(3), "wf", r.work.toFixed(3), "slip", r.slip.toFixed(3), "df", r.df.toFixed(2), r.losses.map((l) => l.id + (l.dh / r.U2 ** 2).toFixed(3)).join(" "), r.in.mach.toFixed(2), r.out.mach.toFixed(2)); }
    const ax = axial({ gas: air(), T0: 288, p0: 101325, m: 20, om: 250 * 2 * Math.PI, pre: 0, from: [0.2262, 0.4526], to: [0.25, 0.45], gap: 0, flow: true, work: 0.98, stages: [{ rotor: { n: 37, c: 0.035, in: 60.64 * RAD, out: 51.67 * RAD }, stator: { n: 40, c: 0.035, in: 27.15 * RAD, out: 11 * RAD } }] });
    console.log(JSON.stringify(ax, (_, v) => (typeof v === "number" ? Number(v.toPrecision(4)) : v)));
    const B = { c: 0, n: 0 }; void B;
    for (const gap of [0.0106 * 0.0319, 0.0247 * 0.0319]) {
      const rm = 0.107; const c2 = (2 * Math.PI * rm * 1.57) / 44;
      const t = turbine({ gas: g, T0: 936.11, p0: 48260, m: 0.277, om: 12000 * Math.PI / 30, from: [0.246 - 0.0638, 0.246], to: [0.249 - 0.0638, 0.249], gap, stages: [{ stator: { n: 44, c: c2, in: 0, out: 68.7 * RAD }, rotor: { n: 36, c: (2 * Math.PI * rm * 1.5) / 36, in: -1 * RAD, out: 68.3 * RAD } }, { stator: { n: 40, c: (2 * Math.PI * rm * 1.56) / 40, in: 0, out: 68.7 * RAD }, rotor: { n: 36, c: (2 * Math.PI * rm * 1.5) / 36, in: -1 * RAD, out: 68.3 * RAD } }] });
      console.log("T .845/.800 35010", t.eta, t.P / 0.277, t.er, JSON.stringify(t.stages[0], (_, v) => (typeof v === "number" ? Number(v.toPrecision(4)) : v)));
    }
    void BURNT;
  });
});
import { pump, gulich } from "./pump";
import { engine, ENGINE0 } from "./engine";
describe("dump3", () => {
  it("x", () => {
    const r = pump({ rho: 998, mu: 1e-3, pv: 2340, om: 1200 * Math.PI / 30, q: 0.1118, hub: 0, eye: 0.26, D2: 0.4, b2: 0.0385, n: 7, b1: 19 * RAD, out: 22.5 * RAD, t: 0.006, stages: 1, ps: 1e5, level: 0, lossS: 0 });
    console.log("SHF 31m", JSON.stringify({ ...r, curve: r.curve.map((c) => [c.q, c.H, c.eta, c.npshr].map((v) => +v.toPrecision(3)).join(" ")) }, null, 1), gulich(0.1118, r.nq));
    const g = engine({ ...ENGINE0, m: 540, bpr: 4, fpr: 2.2, lpr: 2.2, opr: 25, T4: 1550, pd: 0.99, pb: 0.95, pn: 0.99, pnf: 0.98, etaB: 0.99, etaM: 0.99, eF: 0.93, eL: 0.8738, eH: 0.9085, eTH: 0.8999, eTL: 0.9204, fuel: 43.124e6, T4max: 1550 });
    const say = (p: typeof g.design) => console.log(`F ${(p.F / 1000).toFixed(1)} sfc ${(p.sfc * 1e6).toFixed(2)} bpr ${p.bpr.toFixed(2)} fpr ${p.fpr.toFixed(3)} opr ${p.opr.toFixed(1)} T4 ${p.T4.toFixed(0)} N1 ${p.N1.toFixed(1)} N2 ${p.N2.toFixed(1)} m ${p.m0.toFixed(0)} et ${p.etaT.toFixed(3)} ep ${p.etaP.toFixed(3)} e ${p.energy.toExponential(1)} ${p.cap} ${p.choked} w ${((p.work.tlp * 0.99) / p.work.lp).toFixed(5)}`);
    say(g.design);
    for (const [h, M, x] of [[0, 0, 1], [0, 0, 0.8], [0, 0, 0.5], [0, 0, 0.2], [0, 0, 0], [0, 0.3, 1], [5000, 0.6, 1], [11000, 0.8, 1], [11000, 0.8, 0.7], [11000, 0.8, 0]]) { const a = isa(h); try { console.log(h, M, x); say(g.at(a, M * a.a, x)); } catch (e) { console.log((e as Error).message); } }
  });
});
