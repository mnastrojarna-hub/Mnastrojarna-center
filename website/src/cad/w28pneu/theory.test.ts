/**
 * LT28-03: ověření pneumatiky proti vzorcům a publikovanému měření. Očekávaná čísla jsou uzavřené vzorce odvozené mimo program
 * (v komentáři), ne výsledek téhož kódu. Základ: ideální plyn, R 288 J/(kg·K), normální stav ISO 8778.
 */
import { describe, expect, it } from "vitest";
import { solvePipe } from "../w28potrubi/flow";
import { DM3SBAR, fromQn, hose, KAPPA, massFlow, nozzle, PATM, psi, R_AIR, series, T0, toQn } from "./air";
import { AirNet } from "./net";
import { area } from "./ram";
import { build, stroke, type CylSpec } from "./sim";
import { Slide } from "./slide";
import { solveTime, type Model } from "./solve";
import { solveTank } from "./tank";

const off = (got: number, want: number) => Math.abs(got / want - 1);
/** naměřené odchylky pro závěrečnou zprávu: MCAD_ODCHYLKY=1 */
const note = (what: string, got: number, want: number): number => {
  const e = off(got, want);
  if (process.env.MCAD_ODCHYLKY) process.stderr.write(`ODCHYLKA ${what}: ${got.toPrecision(6)} / ${want.toPrecision(6)} = ${(100 * e).toFixed(3)} %\n`);
  return e;
};
const V = 0.01;
const C = 1 * DM3SBAR;
const b = 0.3;
/** isotermická nádoba: d(p/p1)/dt = (C·ρ₀·R·T₀/V)·ψ = ψ/τ */
const tau = V / (C * 1.185 * 288 * 293.15);

describe("řešení v čase", () => {
  it("tuhá lineární soustava y' = −1e6·(y − cos t) sleduje cos t; kyvadlo na pružině má periodu 2π√(m/k)", () => {
    const stiff: Model = { scale: [1], rhs: (t, y, dy) => void (dy[0] = -1e6 * (y[0] - Math.cos(t))) };
    const r = solveTime(stiff, [1], 0, 3, { tol: 1e-5, hmax: 0.2 });
    expect(Math.abs(r.y[0] - Math.cos(3))).toBeLessThan(1e-4);
    expect(r.steps).toBeLessThan(600);
    let cross = 0;
    const osc: Model = { scale: [1, 1], rhs: (_t, y, dy) => void ([dy[0], dy[1]] = [y[1], -4 * y[0]]), guards: (_t, y) => [y[0]], fire: (_i, t) => ((cross = t), true) };
    solveTime(osc, [1, 0], 0, 10, { tol: 1e-6 });
    expect(note("čtvrtperioda m=1, k=4", cross, Math.PI / 4)).toBeLessThan(1e-4);
  });
  it("volný píst bez tření pod stálou silou: v = √(2as), t = √(2s/a); s třením se brzdí podle v²/2gμ a na dorazu stojí", () => {
    const run = (F: number, fr: number, v0 = 0) => {
      const s = new Slide({ m: 2, stroke: 0.5, slideOut: fr, slideIn: fr, holdOut: fr, holdIn: fr }, 0);
      if (v0) s.dir = 1;
      const m: Model = {
        scale: [1e-3, 1e-2],
        rhs: (_t, y, dy) => void ([dy[0], dy[1]] = [s.dir ? y[1] : 0, s.acc(F, y[1])]),
        guards: (_t, y) => { const g: number[] = []; s.guards(F, y[0], y[1], g); return g; },
        fire: (i, t, y) => s.fire(i as 0 | 1, t, F, y),
      };
      const e = solveTime(m, [0, v0], 0, 1, { tol: 1e-5 });
      return { s, x: e.y[0], v: e.y[1] };
    };
    // a = 100/2 = 50 m/s²
    const free = run(100, 0);
    expect(note("volný píst, rychlost dopadu", free.s.hits[0].v, Math.sqrt(2 * 50 * 0.5))).toBeLessThan(1e-4);
    expect(note("volný píst, čas", free.s.hits[0].t, Math.sqrt((2 * 0.5) / 50))).toBeLessThan(1e-4);
    expect([free.x, free.v]).toEqual([0.5, 0]);
    // dojezd: v0 2 m/s, a = 10/2 → s = v²/2a = 0,4 m
    const coast = run(0, 10, 2);
    expect(coast.x).toBeCloseTo(0.4, 5);
    expect(coast.s.dir).toBe(0);
  });
});

describe("průtok odporem", () => {
  it("kritický průtok trysky: m = A·p·√(κ/RT)·(2/(κ+1))^((κ+1)/2(κ−1)); podkriticky elipsa ISO 6358 proti Saint-Venantovu vzorci", () => {
    const o = nozzle(1e-6, 1);
    // pro κ 1,4: m = 0,68473·A·p/√(RT) (učebnice dynamiky plynů)
    expect(off(massFlow(o, 7e5, 300, 1e5, 300), (0.684731 * 1e-6 * 7e5) / Math.sqrt(288 * 300))).toBeLessThan(1e-5);
    let worst = 0;
    for (let r = 0.53; r < 0.98; r += 0.01) {
      const exact = Math.sqrt(((2 * KAPPA) / (KAPPA - 1)) * (r ** (2 / KAPPA) - r ** ((KAPPA + 1) / KAPPA))) / 0.684731;
      worst = Math.max(worst, off(psi(r, o.b), exact));
    }
    expect(worst).toBeLessThan(0.02);
  });
  it("katalogový Qn tam a zpět; dva stejné odpory za sebou mají C/∛2; průtok je symetrický a v nule spojitý", () => {
    expect(toQn({ C: fromQn(0.0125, 0.35), b: 0.35 })).toBeCloseTo(0.0125, 12);
    expect(series({ C, b }, { C, b }).C / C).toBeCloseTo(2 ** (-1 / 3), 9);
    expect(massFlow({ C, b }, 3e5, 300, 2e5, 280)).toBeCloseTo(-massFlow({ C, b }, 2e5, 280, 3e5, 300), 15);
    expect(massFlow({ C, b }, 3e5, 300, 3e5 * (1 - 1e-9), 300)).toBeLessThan(1e-9);
  });
  it("hadice podle ISO 6358-3 proti výpočtu tření v potrubí (Darcy, Colebrook – jiný program): 6 mm × 10 m, 6 → 5 bar, do 10 %", () => {
    const o = hose(0.006, 10);
    const q = massFlow(o, 6e5 + PATM, T0, 5e5 + PATM, T0);
    const pipe = solvePipe({ fluid: { kind: "air", t: 20 }, sections: [{ d: 0.006, l: 10, rise: 0, eps: 1.5e-6, fittings: [] }], pin: 6e5, drop: 1e5 });
    expect(note("hadice 6×10 m, hmotnostní průtok", q, pipe.m)).toBeLessThan(0.1);
  });
});

describe("nádoba", () => {
  // čas z p0 na p při stálé teplotě: kriticky t = τ(r−r0); podkriticky t = τ(1−b)·[asin((r−b)/(1−b))]
  const fillTime = (r0: number, r: number): number => tau * ((Math.max(0, Math.min(b, r) - r0)) + (1 - b) * (Math.asin((Math.max(b, r) - b) / (1 - b)) - Math.asin((Math.max(b, r0) - b) / (1 - b))));
  const P = 6e5 + PATM;
  it("plnění 10 l při stálé teplotě: přesný čas kritické i podkritické části", () => {
    for (const to of [0.8e5, 3e5, 5e5, 5.9e5]) {
      const r = solveTank({ V, fill: true, p: 6e5, to, o: { C, b }, heat: Infinity });
      expect(note(`plnění izotermicky na ${to / 1e5} bar`, r.time!, fillTime(PATM / P, (to + PATM) / P)), `${to}`).toBeLessThan(0.002);
      expect(r.leak).toBeLessThan(1e-12);
    }
  });
  it("plnění bez výměny tepla: tlak roste κkrát rychleji, teplota podle bilance energie", () => {
    const r = solveTank({ V, fill: true, p: 6e5, to: 5e5, o: { C, b }, heat: 0 });
    const t = fillTime(PATM / P, (5e5 + PATM) / P) / KAPPA;
    expect(note("plnění adiabaticky na 5 bar", r.time!, t)).toBeLessThan(0.002);
    // T = κT₀ / (1 + (κ−1)·p0/p) pro plnění ze stejně teplého zdroje (1. zákon pro otevřenou soustavu)
    const p = 5e5 + PATM;
    expect(note("teplota po plnění", r.t2, (KAPPA * T0) / (1 + (KAPPA - 1) * (PATM / p)))).toBeLessThan(0.002);
  });
  it("vyprázdnění: izotermicky p = p0·e^(−t/τ), adiabaticky p = p0·(1 + (κ−1)t/2τ)^(−2κ/(κ−1)) – kritická část", () => {
    const to = 3e5;
    const r = (P / (to + PATM));
    expect(PATM / (to + PATM)).toBeLessThan(b);
    expect(note("vyprázdnění izotermicky 6 → 3 bar", solveTank({ V, fill: false, p: 6e5, to, o: { C, b }, heat: Infinity }).time!, tau * Math.log(r))).toBeLessThan(0.002);
    const a = solveTank({ V, fill: false, p: 6e5, to, o: { C, b }, heat: 0 });
    expect(note("vyprázdnění adiabaticky 6 → 3 bar", a.time!, ((2 * tau) / (KAPPA - 1)) * (r ** ((KAPPA - 1) / (2 * KAPPA)) - 1))).toBeLessThan(0.002);
    expect(off(a.t2, T0 * r ** (-(KAPPA - 1) / KAPPA))).toBeLessThan(0.002);
  });
  it("naměřená data (Dutton, Coverdill, Int. J. Engng Ed. 13, 1997, obr. 4 a 6): vyprázdnění a plnění dvou nádob tryskou 1,63 a 6,36 mm", () => {
    // odečteno z grafů: bezrozměrný čas t/(V/(A·a0)) a tlak; nejistota měření ±0,0075 (vyprázdnění), ±0,015 (plnění) v tlaku a ±0,15 / ±0,08 v čase
    const at = (s: { t: number; p: number }[], t: number): number => {
      const i = s.findIndex((q) => q.t >= t);
      return s[i - 1].p + ((s[i].p - s[i - 1].p) * (t - s[i - 1].t)) / (s[i].t - s[i - 1].t);
    };
    for (const [n, vol, d, ratio, fill, pts, tol] of [
      ["vyprázdnění 4,92 l, 6,36 mm", 4.92e-3, 6.36e-3, 0.085, false, [[1, 0.475], [2, 0.247], [3, 0.135]], 0.015],
      ["vyprázdnění 29,1 l, 1,63 mm", 29.1e-3, 1.63e-3, 0.093, false, [[1, 0.527], [2, 0.32], [3, 0.19]], 0.015],
      ["plnění 4,92 l, 6,36 mm", 4.92e-3, 6.36e-3, 0.054, true, [[0.5, 0.358], [1, 0.66], [1.5, 0.915]], 0.03],
      ["plnění 29,1 l, 1,63 mm", 29.1e-3, 1.63e-3, 0.028, true, [[0.48, 0.306], [1, 0.6], [1.5, 0.847]], 0.03],
    ] as const) {
      const A = (Math.PI / 4) * d * d;
      const tc = vol / (A * Math.sqrt(1.4 * 287 * 295));
      // charakteristické časy z tabulky 1 článku (0,45 s a 40,5 s)
      expect(off(tc, vol < 0.01 ? 0.45 : 40.5)).toBeLessThan(0.01);
      const ref = fill ? PATM : PATM / ratio;
      const r = solveTank({ V: vol, fill, p: fill ? 0 : ref - PATM, ...(fill ? { from: (ratio - 1) * PATM } : {}), to: fill ? -1 : 50, o: nozzle(A, 1) });
      for (const [t, p] of pts) expect(Math.abs(at(r.samples, t * tc) / ref - p), `${n} t ${t}`).toBeLessThan(tol);
    }
  });
});

/** lehký válec se škrcením odvodu: ustálí se */
const steady: CylSpec = { D: 0.05, d: 0.02, stroke: 1, mass: 0, valve: { C: 20 * DM3SBAR, b: 0.4 }, throttle: { out: 0.5 * DM3SBAR, in: 0.5 * DM3SBAR } };
describe("válec", () => {
  it("ustálená rychlost při kritickém škrcení odvodu a stálé teplotě: v = C·ρ₀·R·T₀/S", () => {
    for (const way of ["out", "in"] as const) {
      const r = stroke(steady, { p: 6e5 }, { way, vary: { heat: Infinity } });
      const mid = r.samples.filter((s) => s.x > 0.4 && s.x < 0.6);
      const v = Math.abs((mid[mid.length - 1].x - mid[0].x) / (mid[mid.length - 1].t - mid[0].t));
      const S = way === "out" ? (Math.PI / 4) * (0.05 ** 2 - 0.02 ** 2) : (Math.PI / 4) * 0.05 ** 2;
      // 0,5 dm³/(s·bar) → 0,5e−8·1,185·288·293,15 = 5,002e−4 m³/s
      expect(note(`ustálená rychlost ${way}`, v, 5.0023e-4 / S)).toBeLessThan(0.01);
      // rovnováha sil: tlak v brzdicí komoře = (p1·S1 − pa·(S1−S2) − F)/S2
      const s = mid[mid.length >> 1];
      const { a, b: B } = area(steady);
      // tření bez zadání: 5 % z 6 bar · 19,635 cm² = 58,9 N a stejně na každých 0,3 m/s
      const F = 58.905 * (1 + v / 0.3);
      const want = way === "out" ? (s.pa * a - PATM * (a - B) - F) / B : (s.pb * B + PATM * (a - B) - F) / a;
      expect(note(`tlak v brzdicí komoře ${way}`, way === "out" ? s.pb : s.pa, want)).toBeLessThan(0.01);
    }
  });
  it("uzavřené komory: malé kmity mají úhlovou rychlost √(κ·S²·p/m·(1/V1 + 1/V2)) a energie se neztrácí", () => {
    const S = 1e-3;
    const L = 0.2;
    const net = new AirNet(0);
    const k = net.slide({ m: 5, stroke: L, slideOut: 0, slideIn: 0, holdOut: 0, holdIn: 0 }, 0.101, () => 0);
    const mk = (sign: 1 | -1) => net.volume(1e-6, 1, 5e5, { slide: k, area: S, rim: 0.1, sign });
    const [a, b2] = [mk(1), mk(-1)];
    // rovnovážné tlaky jsou v poloze 0,101: vychýlí se rychlostí
    const y0 = net.y0.slice();
    const i = net.slides[k].i;
    y0[i + 1] = 0.01;
    net.slides[k].dir = 1;
    const zero: number[] = [];
    let last = 0.01;
    const E0 = y0[net.nodes[a].i + 1] + y0[net.nodes[b2].i + 1] + 0.5 * 5 * 0.01 ** 2;
    let E1 = E0;
    solveTime(net, y0, 0, 0.5, { tol: 1e-6, step: (t, y) => {
      if (last !== 0 && y[i + 1] === 0) zero.push(t);
      last = y[i + 1];
      E1 = y[net.nodes[a].i + 1] + y[net.nodes[b2].i + 1] + 0.5 * 5 * y[i + 1] ** 2;
    } });
    const w = Math.sqrt(((1.4 * S * S * 5e5) / 5) * (1 / (S * 0.101 + 1e-6) + 1 / (S * 0.099 + 1e-6)));
    const got = Math.PI / ((zero[6] - zero[0]) / 6);
    expect(note("vlastní kmity pístu na vzduchu", got, w)).toBeLessThan(0.002);
    expect(Math.abs(E1 - E0) / (0.5 * 5 * 0.01 ** 2)).toBeLessThan(0.02);
  });
  it("bilance hmoty: co odešlo ze zdroje, je v objemech a v okolí; tuhá soustava (malý válec, obří rozvodič) ji drží také", () => {
    const tiny: CylSpec = { D: 0.008, d: 0.004, stroke: 0.01, valve: { C: 50 * DM3SBAR, b: 0.4, shift: 0.01 }, hose: { d: 0.004, l: 0.05 }, throttle: { out: 0.01 * DM3SBAR, in: 0.01 * DM3SBAR }, dead: 1e-8 };
    for (const c of [steady, { ...steady, mass: 20, cushion: { l: 0.02, out: 0.2 * DM3SBAR, in: 0.2 * DM3SBAR }, hose: { d: 0.006, l: 3 } }, tiny]) for (const way of ["out", "in"] as const) {
      const r = stroke(c, { p: 6e5, tank: 2e-3, feed: { C: 5 * DM3SBAR, b } }, { way });
      expect(r.done).toBe(true);
      expect(r.leak).toBeLessThan(1e-9);
      expect(r.steps).toBeLessThan(20_000);
    }
    // nezávisle: spotřeba = náplň komory (p·V/RT po ohřátí na teplotu stěny) minus to, co v ní bylo
    const r = stroke({ ...steady, dead: 2e-5 }, { p: 6e5 }, { way: "out", vary: { heat: Infinity }, tol: 1e-5 });
    const A = (Math.PI / 4) * 0.05 ** 2;
    const s = r.samples.at(-1)!;
    const fill = (s.pa * (A + 2e-5 + 2e-6) - PATM * (2e-5 + 2e-6)) / (R_AIR * T0);
    expect(note("spotřeba na vysunutí", r.air, fill)).toBeLessThan(0.005);
  });
  it("energie při vysunutí bez výměny tepla: E = E0 + cp·T₀·m − ∫p dV", () => {
    const c: CylSpec = { ...steady, throttle: undefined, mass: 20, dead: 2e-5 };
    const { net, cyl, src } = build([{ spec: c, side: "in" }], { p: 6e5 }, undefined, { heat: 0 });
    cyl[0].spool.set(0, [1, 0, 0, 1]);
    const n = net.nodes[cyl[0].a];
    const i = net.slides[cyl[0].slide].i;
    let [W, x, p] = [0, 0, PATM];
    const end = solveTime(net, net.y0, 0, 0.3, { tol: 1e-5, hmax: 1e-3, step: (_t, y) => {
      net.read(y);
      W += ((p + n.p) / 2) * (Math.PI / 4) * 0.05 ** 2 * (y[i] - x);
      [x, p] = [y[i], n.p];
    } });
    const m = -end.y[net.nodes[src].i];
    const E0 = (PATM * 2e-5) / 0.4;
    // do zdroje se nic nevrací, dokud v komoře není víc než tlak zdroje
    expect(note("energie vzduchu v komoře", end.y[n.i + 1], E0 + 1008 * T0 * m - W)).toBeLessThan(0.005);
  });
  it("práh síly: válec se rozjede, jen když p·S překoná zátěž, tíhu a rozjezdové tření", () => {
    // ⌀32, 6 bar: 482,5 N; tření 20 N → rozjezd 26 N
    const c = (f: number): CylSpec => ({ D: 0.032, d: 0.012, stroke: 0.1, friction: { dry: 20, start: 26 }, load: { f, pull: false }, valve: { C: 5 * DM3SBAR, b } });
    const F = 6e5 * (Math.PI / 4) * 0.032 ** 2;
    expect(stroke(c(F - 26 - 5), { p: 6e5 }, { way: "out" }).done).toBe(true);
    const no = stroke(c(F - 26 + 5), { p: 6e5 }, { way: "out" });
    expect(no.done).toBe(false);
    expect(no.x).toBeCloseTo(0, 9);
  });
  it("vydaný případ (Doll, Neumann, Sawodny 2015, obr. 1): 15 kg, 400 mm, 0,5 s zvládne už průměr 25 mm, i když s rezervou jen malou", () => {
    const c = (C0: number): CylSpec => ({ D: 0.025, d: 0.01, stroke: 0.4, mass: 15, valve: { C: C0 * DM3SBAR, b: 0.3 } });
    expect(stroke(c(4), { p: 6e5 }, { way: "out" }).time!).toBeLessThan(0.5);
    expect(stroke(c(0.3), { p: 6e5 }, { way: "out" }).time!).toBeGreaterThan(0.5);
  });
});
