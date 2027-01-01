/**
 * Vlna 28, LT28-09 – let proti číslům spočteným mimo tento kód: publikované příklady (books.testdata.ts), ruční vzorce, zákony
 * zachování. Odchylky, které zkouška připouští, jsou naměřené hodnoty s malou rezervou.
 */
import { describe, expect, it } from "vitest";
import { Sim } from "../w28soustava/sim";
import { CALM, calibrated, EARTH, geopotential, isa, machOf, RGAS, type Earth, type Wind } from "./atmos";
import { Body, NEUTRAL, openAir, quat, type Env } from "./body";
import { CHECK, jet, JET, LIGHT, light } from "./books.testdata";
import { burn, thrustMax } from "./force";
import { fly, parked, type Job, P } from "./job";
import { eigenvalues, linearize, modesOf, type Mode } from "./modes";
import { loadAt, RAD, type Plane } from "./plane";
import { flightModel } from "./plant";
import { leg, sample } from "./sample";
import { trim } from "./trim";

const FT = 0.3048;
const off = (got: number, want: number): number => Math.abs(got / want - 1);
const job = (o: Partial<Job>): Job => ({ plane: sample(), want: { h: 11000, speed: { kind: "M", v: 0.8 } }, wind: CALM, dT: 0, ground: 0, time: 0, moves: [], fail: [], ...o });
/** tuhé těleso bez řízení, krokované samo */
const loose = (p: Plane, env: Env, y: Float64Array, time: number) => new Sim({ els: [{ name: P, k: "model", in: NEUTRAL_IN, make: () => flightModel(p, env, y) }], time }, { tol: 1e-9, maxSteps: 1e6 });
const NEUTRAL_IN = [0, 0, 0, 0, 0, 0, 0, 0];
const bare = (o: { kg: number; I: readonly number[]; S?: number; b?: number; c?: number; d?: Plane["aero"]["sets"][0]["c"] }): Plane => ({
  name: "těleso", mass: { m: o.kg, cog: [0, 0, 0], I: [o.I[0], o.I[1], o.I[2], o.I[3] ?? 0, o.I[4] ?? 0, o.I[5] ?? 0] }, tanks: [], engines: [], gear: [], ctrls: {},
  aero: { S: o.S ?? 1, b: o.b ?? 1, c: o.c ?? 1, ref: [0, 0, 0], axes: 0, beta: 3, sets: [{ M: 0.3, alpha: [-4, 4], c: o.d ?? {} }] },
});

describe("atmosféra", () => {
  it("ISA proti tabulkám normy (ICAO Doc 7488, ISO 2533)", () => {
    // geopotenciální výška m, teplota K, tlak Pa, hustota kg/m³
    for (const [H, T, p, rho] of [[0, 288.15, 101325, 1.225], [1000, 281.65, 89874.6, 1.11164], [5000, 255.65, 54019.9, 0.736116], [11000, 216.65, 22632, 0.363918], [15000, 216.65, 12044.6, 0.193674], [20000, 216.65, 5474.88, 0.0880349], [32000, 228.65, 868.014, 0.013225]]) {
      const a = isa(H);
      expect(a.T).toBeCloseTo(T, 6);
      expect(off(a.p, p)).toBeLessThan(2e-5);
      expect(off(a.rho, rho)).toBeLessThan(3e-5);
    }
    expect(isa(0).a).toBeCloseTo(340.294, 3);
    expect(geopotential(11019)).toBeCloseTo(11000, 0);
  });
  it("údaj rychloměru: u země stejný, ve výšce z tlaku; zpět totéž", () => {
    expect(calibrated(0.3, 101325)).toBeCloseTo(0.3 * isa(0).a, 9);
    // ručně: qc = 22632·((1 + 0,2·0,64)^3,5 − 1) = 11 867,6 Pa; CAS = a0·√(5·((qc/p0 + 1)^(2/7) − 1)) = 136,43 m/s
    expect(calibrated(0.8, 22632)).toBeCloseTo(136.43, 1);
    expect(machOf(calibrated(0.8, 22632), 22632)).toBeCloseTo(0.8, 12);
  });
});

describe("volné těleso", () => {
  const free: Env = { ...openAir(0), g: 0, vacuum: true };
  it("bez sil drží energii i moment hybnosti (nesouměrný setrvačník, 200 s)", () => {
    const I = [2, 5, 6, 0.3, -0.4, 0.2];
    const p = bare({ kg: 10, I });
    const y = new Float64Array(14);
    y.set(quat(0.3, 0.4, 0.5), 6);
    y.set([1, 2, -0.5], 10);
    const s = loose(p, free, y, 200);
    const hyb = (q: ArrayLike<number>) => {
      const b = new Body(p, free);
      b.run(0, q, NEUTRAL);
      const [x, yy, z, xy, xz, yz] = I;
      // osy letadla mají X a Z obráceně: deviační xy a yz mění znaménko
      const T = [[x, xy, -xz], [xy, yy, yz], [-xz, yz, z]];
      const h = T.map((r) => r[0] * q[10] + r[1] * q[11] + r[2] * q[12]);
      return [0, 1, 2].map((i) => b.R[3 * i] * h[0] + b.R[3 * i + 1] * h[1] + b.R[3 * i + 2] * h[2]);
    };
    const e = new Body(p, free);
    const [H0, E0] = [hyb(s.y), e.energy(s.y)];
    s.advance(200);
    const H1 = hyb(s.y);
    const H = Math.hypot(...H0);
    for (let i = 0; i < 3; i++) expect(Math.abs(H1[i] - H0[i]) / H).toBeLessThan(2e-5);
    expect(off(e.energy(s.y), E0)).toBeLessThan(1e-5);
  });
  const spin = (lat = 0): Earth => ({ ...EARTH, lat, lon: 0 });
  const close = (got: number[], want: readonly number[], tol: number) => got.forEach((v, i) => expect(Math.abs(v - want[i]), `${v} proti ${want[i]}`).toBeLessThan(tol));
  const run = (p: Plane, env: Env, t: number) => {
    const y = new Float64Array(14);
    y.set(quat(0, 0, 0), 6);
    y.set([10 * RAD, 20 * RAD, 30 * RAD], 10);
    const s = loose(p, env, y, t);
    s.advance(t);
    const g = (k: string) => s.get(`${P}.${k}`);
    return { s, g, rates: () => [g("p") / RAD, g("q") / RAD, g("r") / RAD], euler: () => [g("phi") / RAD, g("theta") / RAD, g("psi") / RAD] };
  };
  const high = (spun: boolean): Env => ({ ...openAir(30_000 * FT), earth: { ...spin(), spin: spun ? EARTH.spin : 0 } });
  it("kvádr s rotací, veřejný zkušební případ 2 (bez tlumení)", () => {
    const { brick: b } = CHECK;
    const p = bare({ kg: b.kg, I: b.I });
    close(run(p, high(true), 10).rates(), b.free.rates10, 1e-3);
    close(run(p, high(true), 10).euler(), b.free.euler10, 2e-3);
    const r = run(p, high(true), 30);
    close(r.rates(), b.free.rates30, 2e-3);
    close(r.euler(), b.free.euler30, 3e-3);
    // zdroj počítá s elipsoidem WGS-84, tady koule: tíže na rovníku se liší o 0,09 %
    expect(Math.abs(r.g("h") / FT - b.free.h30)).toBeLessThan(14);
  });
  it("kvádr s rotací, veřejný zkušební případ 3 (tlumení vzduchem)", () => {
    const { brick: b } = CHECK;
    const p = bare({ kg: b.kg, I: b.I, S: b.S, b: b.b, c: b.c, d: { Clp: -1, Cmq: -1, Cnr: -1 } });
    // programy ve zdroji se mezi sebou liší v úhlech o 0,3°, v rychlostech o 0,005°/s
    close(run(p, high(true), 5).rates(), b.damped.rates5, 0.03);
    close(run(p, high(true), 10).euler(), b.damped.euler10, 0.4);
  });
  it("koule s odporem na kulaté zemi, veřejné zkušební případy 4 a 5 (bez rotace a s rotací země)", () => {
    const { ball: b } = CHECK;
    const p = bare({ kg: b.kg, I: [b.I, b.I, b.I], S: b.S, d: { CD0: 0.1 } });
    const a10 = run(p, high(false), 10);
    expect(Math.abs(a10.g("h") / FT - b.still.h10)).toBeLessThan(0.05);
    expect(off(-a10.g("vz") / FT, b.still.v10)).toBeLessThan(2e-5);
    const a = run(p, high(false), 30);
    expect(Math.abs(a.g("h") / FT - b.still.h30)).toBeLessThan(0.3);
    expect(off(-a.g("vz") / FT, b.still.v30)).toBeLessThan(5e-5);
    close(a.euler(), b.still.euler30, 1e-3);
    const c = run(p, high(true), 30);
    expect(Math.abs(c.g("h") / FT - b.spin.h30)).toBeLessThan(0.3);
    expect(off(-c.g("vz") / FT, b.spin.v30)).toBeLessThan(5e-5);
    expect(off(c.g("gs") / FT, b.spin.east30)).toBeLessThan(5e-4);
    expect(off(c.g("lon") / RAD, b.spin.lon30)).toBeLessThan(5e-4);
    close(c.euler(), b.spin.euler30, 2e-3);
    expect(c.s.balance().err).toBeLessThan(1e-6);
  });
  it("kulatá rotující země ve střední šířce drží energii", () => {
    const y = new Float64Array(14);
    y.set(quat(0, 0, 0), 6);
    y.set([150, 180, -300], 3);
    const env: Env = { ...openAir(1000), vacuum: true, earth: spin(50 * RAD) };
    const s = loose(bare({ kg: 5, I: [1, 1, 1] }), env, y, 60);
    const b = new Body(bare({ kg: 5, I: [1, 1, 1] }), env);
    const E0 = b.energy(s.y);
    s.advance(60);
    expect(Math.abs(b.energy(s.y) - E0) / E0).toBeLessThan(1e-7);
  });
});

describe("publikované příklady kmitů", () => {
  const mode = (m: Mode[], n: Mode["name"]) => m.find((q) => q.name === n)!.l;
  /** hustota z knihy: při tlaku výšky se dorovná teplotou */
  const jetTrim = () => {
    const a = isa(JET.h);
    const dT = a.p / (RGAS * JET.rho) - a.T;
    const M = JET.V / isa(JET.h, dT).a;
    return trim(jet(M), { ...openAir(JET.h), dT }, { h: JET.h, speed: { kind: "V", v: JET.V } });
  };
  it("dopravní letoun (Etkin, Reid): podélné i stranové kmity", () => {
    const t = jetTrim();
    const m = modesOf(linearize(t, { still: true }), JET.V);
    const near = (l: { re: number; im: number }, re: number, im: number, tol: number) => expect(Math.hypot(l.re - re, l.im - im) / Math.hypot(re, im)).toBeLessThan(tol);
    near(mode(m, "short"), -0.3719, 0.8875, 0.002);
    near(mode(m, "phugoid"), -0.003289, 0.06723, 0.002);
    near(mode(m, "dutch"), -0.033011, 0.94655, 0.002);
    expect(off(mode(m, "roll").re, -0.56248)).toBeLessThan(0.002);
    expect(off(mode(m, "spiral").re, -0.0072973)).toBeLessThan(0.005);
  });
  it("lehké letadlo (Nelson): podélné kmity do 0,5 %, holandský krok do 1 % (kniha počítá se zaokrouhlenou maticí)", () => {
    const t = trim(light(), openAir(0), { h: 0, speed: { kind: "V", v: LIGHT.V } });
    const m = modesOf(linearize(t, { still: true }), LIGHT.V);
    const near = (l: { re: number; im: number }, re: number, im: number, tol: number) => expect(Math.hypot(l.re - re, l.im - im) / Math.hypot(re, im)).toBeLessThan(tol);
    near(mode(m, "short"), -2.51, 2.59, 0.005);
    near(mode(m, "phugoid"), -0.0171, 0.213, 0.006);
    near(mode(m, "dutch"), -0.487, 2.335, 0.01);
    expect(off(mode(m, "roll").re, -8.435)).toBeLessThan(0.002);
    // spirála je rozdíl dvou téměř stejných čísel: 0,0004 1/s
    expect(Math.abs(mode(m, "spiral").re + 0.00877)).toBeLessThan(0.0006);
  });
  it("součinitele ve stabilitních osách: pootočené osy letadla o 5° dají stejné stranové kmity", () => {
    const a = 5 * RAD;
    const p = light();
    const [x, , z] = p.mass.I;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const q = p.aero.sets[0].c;
    // osa X letadla míří o 5° níž než osa stabilitní, úhel náběhu je o 5° větší v opačném smyslu
    const turned: Plane = {
      ...p, mass: { ...p.mass, I: [x * c * c + z * s * s, p.mass.I[1], x * s * s + z * c * c, 0, (z - x) * s * c, 0] },
      aero: { ...p.aero, axes: a, sets: [{ M: 0.158, alpha: [-0.3, 0.4], c: { ...q, CL0: q.CL0! - q.CLa! * a, CD0: q.CD0! - q.CDa! * a, Cm0: -q.Cma! * a } }] },
    };
    const w = { h: 0, speed: { kind: "V", v: LIGHT.V } } as const;
    const [m, n] = [p, turned].map((u) => modesOf(linearize(trim(u, openAir(0), w), { still: true }), LIGHT.V));
    for (const k of ["dutch", "roll"] as const) expect(Math.hypot(mode(m, k).re - mode(n, k).re, mode(m, k).im - mode(n, k).im) / Math.hypot(mode(m, k).re, mode(m, k).im), k).toBeLessThan(0.005);
  });
  it("odezva dopravního letounu na výškovku v čase proti přesnému řešení lineární soustavy (mimo program)", () => {
    const a = isa(JET.h);
    const dT = a.p / (RGAS * JET.rho) - a.T;
    const M = JET.V / isa(JET.h, dT).a;
    const f = fly(job({ plane: jet(M), dT, want: { h: JET.h, speed: { kind: "V", v: JET.V } }, time: 20, moves: [{ ch: "e", pts: [[0, 1e-3], [20, 1e-3]], rel: true }] }));
    const at = (t: number, k: string) => {
      const i = f.sim.ts.findIndex((x) => x >= t - 1e-9);
      return f.sim.rows[i][f.sim.slot(`${P}.${k}`)];
    };
    const th0 = f.start!.tell.th;
    // přesné řešení 5 rovnic (i s ubýváním hustoty s výškou) pro výchylku 1e-3 rad
    for (const [t, V, th, h] of [[2, 6.56914e-3, -1.40617e-3, -2.988746e-2], [5, 5.987058e-2, -2.938743e-3, -0.6653036], [20, 0.6367519, -5.692313e-3, -12.86452]]) {
      expect(off(at(t, "V") - JET.V, V)).toBeLessThan(0.004);
      expect(off(at(t, "theta") - th0, th)).toBeLessThan(0.002);
      expect(off(at(t, "h") - JET.h, h)).toBeLessThan(0.003);
    }
  });
  it("vlastní čísla matice: známé kořeny včetně dvojice", () => {
    // průvodní matice (x−1)(x+2)(x²+2x+5)(x−0,001)
    const c = [1, 2.999, 4.997, 0.995, -10.001, 0.01];
    const n = 5;
    const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === 0 ? -c[j + 1] : i === j + 1 ? 1 : 0)));
    const e = eigenvalues(A).sort((a, b) => a.re - b.re || a.im - b.im);
    [[-2, 0], [-1, -2], [-1, 2], [0.001, 0], [1, 0]].forEach(([re, im], i) => expect(Math.hypot(e[i].re - re, e[i].im - im)).toBeLessThan(1e-10));
  });
});

describe("ustálený let", () => {
  /** letadlo, u kterého výškovka nezvedá, aby šel vztlak spočítat ručně */
  const pure = (): Plane => {
    const p = sample();
    return { ...p, tanks: [], engines: p.engines.map((e) => ({ ...e, at: [27.5, e.at[1], -0.5] as [number, number, number], idle: 0 })), aero: { ...p.aero, ref: [27.5, 0, -0.5], sets: [{ M: 0.3, alpha: [-0.1, 0.2], c: { CL0: 0.25, CLa: 5, CD0: 0.02, CDk: 0.05, Cm0: 0.03, Cma: -1, Cmq: -20, Cmde: -1.3, CYb: -0.75, Clb: -0.17, Clp: -0.42, Clda: -0.1, Cnb: 0.13, Cnr: -0.2, Cndr: -0.095 } }] } };
  };
  it("klouzání bez motoru: sklon dráhy z poměru odporu a vztlaku", () => {
    const t = trim(pure(), openAir(2000), { h: 2000, speed: { kind: "V", v: 120 }, thr: 0 });
    const q = 0.5 * isa(2000).rho * 120 ** 2 * 360;
    let g = 0;
    for (let i = 0; i < 50; i++) {
      const CL = (150_000 * 9.80665 * Math.cos(g)) / q;
      g = -Math.atan((0.02 + 0.05 * CL * CL) / CL);
    }
    expect(off(t.gamma, g)).toBeLessThan(1e-9);
  });
  it("vodorovná zatáčka: rychlost zatáčení g·tan φ / V a přetížení 1 / cos φ", () => {
    const t = trim(pure(), openAir(2000), { h: 2000, speed: { kind: "V", v: 150 }, bank: 30 * RAD });
    // tah motorů leží v ose letadla a o sin α pomáhá vztlaku, proto se porovnává kolmá složka k dráze
    expect(off(t.turn, (9.80665 * Math.tan(30 * RAD)) / 150)).toBeLessThan(1e-9);
    const L = 150_000 * 9.80665 / Math.cos(30 * RAD) - t.tell.T * Math.sin(t.alpha);
    expect(off(t.CL * 0.5 * isa(2000).rho * 150 ** 2 * 360, L)).toBeLessThan(1e-9);
  });
  it("vyvážený let zůstane v čase vyvážený a energie sedí", () => {
    // bez nádrží: s palivem letadlo lehne a pomalu stoupá
    const f = fly(job({ time: 60, plane: { ...sample(), tanks: [], mass: { m: 200_000, cog: [27.5, 0, -0.6], I: [1.3e7, 2.4e7, 3.4e7, 0, -1e6, 0] } } }));
    expect(Math.abs(f.sim.get(`${P}.h`) - 11000)).toBeLessThan(1e-3);
    expect(f.balance.err).toBeLessThan(1e-7);
    expect(f.error).toBeLessThan(1e-3);
  });
  it("poryv 1 − cos svisle proti pohybu s jedním stupněm volnosti (mimo program)", () => {
    const p = pure();
    const heavy: Plane = { ...p, mass: { m: 180_000, cog: [27.5, 0, -0.5], I: [1e7, 1e13, 1e13, 0, 0, 0] }, aero: { ...p.aero, sets: [{ M: 0.3, alpha: [-0.2, 0.3], c: { CL0: 0.25, CLa: 5, CD0: 0, Cmde: -1.3 } }] }, engines: [{ at: [27.5, 0, -0.5], kind: "plain", T0: 1, idle: 0, tau: 1, rate: 1, sfc: 0 }] };
    const f = fly(job({ plane: heavy, time: 1.2, want: { h: 3000, speed: { kind: "V", v: 200 }, thr: 0 }, wind: { ...CALM, gusts: [{ dir: "up", U: 0.5, L: 120, t: 0 }] } }));
    // jen svislý pohyb: největší přírůstek přetížení 0,036390
    expect(off(f.sim.max[f.sim.slot(`${P}.nz`)] - f.sim.rows[0][f.sim.slot(`${P}.nz`)], 0.03639)).toBeLessThan(0.01);
  });
  it("vítr nemění let vůči vzduchu, jen rychlost nad zemí", () => {
    const w: Wind = { n: 0, e: 20, gusts: [] };
    const a = trim(sample(), openAir(5000), { h: 5000, speed: { kind: "V", v: 180 } });
    const b = trim(sample(), { ...openAir(5000), wind: w }, { h: 5000, speed: { kind: "V", v: 180 }, psi: Math.PI / 2 });
    expect(b.alpha).toBeCloseTo(a.alpha, 10);
    expect(b.tell.gs).toBeCloseTo(200, 8);
  });
});

describe("motor, palivo, podvozek", () => {
  const e = { at: [0, 0, 0] as [number, number, number], T0: 1e5, idle: 0.05, tau: 1, rate: 1, sfc: 1.27e-5 };
  it("dvouproudový motor: ruční výpočet tahu a spotřeby", () => {
    // 11 km, M 0,8: δ0 = 0,22336·1,128^3,5 = 0,34048; f = 1 − 0,49·√0,8 = 0,56173 → 19 126 N
    expect(off(thrustMax({ ...e, kind: "fan" }, isa(11000), 0.8 * isa(11000).a), 19126)).toBeLessThan(3e-4);
    expect(off(burn({ ...e, kind: "fan" }, isa(11000), 0.8 * isa(11000).a, 1000), 1.27e-2 * 1.96 * Math.sqrt(216.65 / 288.15))).toBeLessThan(1e-9);
  });
  it("palivo ubývá a posouvá těžiště podle momentů", () => {
    const p = sample();
    const a = loadAt(p, 0);
    const b = loadAt(p, 10_000);
    expect(a.m).toBe(200_000);
    expect(a.cog[0]).toBeCloseTo((150 * 27.5 + 10 * 25.5 + 40 * 28) / 200, 9);
    expect(b.cog[0]).toBeCloseTo((150 * 27.5 + 40 * 28) / 190, 9);
    expect(loadAt(p, 30_000).cog[1]).toBe(0);
    // dvojice nádrží ±8 m: 40 t · 64 m²
    expect(b.I[0]).toBeCloseTo(1e7 + 40_000 * 64 + 150_000 * (-0.5 - b.cog[2]) ** 2 + 40_000 * (-0.8 - b.cog[2]) ** 2, -1);
    const f = fly(job({ time: 30, plane: { ...p, engines: [{ ...e, kind: "plain", at: [27.5, 0, -0.5], T0: 2e5, idle: 1, sfc: 2e-5 }] }, want: { h: 5000, speed: { kind: "V", v: 200 }, thr: 1 } }));
    expect(50_000 - f.sim.get(`${P}.fuel`)).toBeCloseTo(2e5 * 2e-5 * 30, 6);
  });
  it("vypuštění z klidu na podvozku: stojí, a rozjezd sedí se vzorcem s odporem", () => {
    const p = sample();
    const low = Math.min(...p.gear.map((l) => l.at[2]));
    const plain: Plane = {
      ...p, tanks: [], mass: { m: 150_000, cog: [27.5, 0, -0.5], I: p.mass.I },
      engines: [{ at: [27.5, 0, low], kind: "plain", T0: 4e5, idle: 1, tau: 1, rate: 1, sfc: 0 }],
      aero: { ...p.aero, ref: [27.5, 0, low], sets: [{ M: 0.3, alpha: [-0.2, 0.3], c: { CD0: 0.03 } }] },
    };
    const env = openAir(0);
    const y = parked(plain, env, 0, NEUTRAL);
    const s = new Sim({ els: [{ name: P, k: "model", in: [0, 0, 0, 0, 0, 1, 0, 1], make: () => flightModel(plain, env, y) }], time: 29.20631 }, { tol: 1e-7 });
    s.advance(29.20631);
    // m·dv/dt = T − μ·m·g − k·v²: 70 m/s za 29,206 s na dráze 1037,77 m
    expect(off(s.get(`${P}.gs`), 70)).toBeLessThan(0.002);
    expect(off(s.get(`${P}.north`), 1037.77)).toBeLessThan(0.002);
  });
  it("svislý kmit na podvozku: kmitočet a útlum z tuhosti", () => {
    const kg = 30_000;
    const p: Plane = { ...bare({ kg, I: [1e5, 1e5, 1e5] }), gear: [leg([-2, 0, -2], 0.4, 10_000), leg([1, -3, -2], 0.4, 10_000), leg([1, 3, -2], 0.4, 10_000)] };
    const env = { ...openAir(0), vacuum: true };
    const y = parked(p, env, 0, NEUTRAL);
    const z0 = y[2];
    // 3 nohy po 10 t: stlačení 0,2 m, ω = √(g/0,2) = 7,004 rad/s, ζ = 0,35
    expect(-z0).toBeCloseTo(2 - 0.2, 6);
    y[2] += 0.05;
    const s = new Sim({ els: [{ name: P, k: "model", in: [0, 0, 0, 0, 0, 0, 0, 1], make: () => flightModel(p, env, y) }], time: 0.5 }, { tol: 1e-8 });
    s.advance(0.5);
    // s naladěním ζ = 0,35 (c = 0,7·√(k·m))
    const [w, z] = [Math.sqrt(9.80665 / 0.2), 0.35];
    const wd = w * Math.sqrt(1 - z * z);
    const x = 0.05 * Math.exp(-z * w * 0.5) * (Math.cos(wd * 0.5) + (z / Math.sqrt(1 - z * z)) * Math.sin(wd * 0.5));
    expect(Math.abs(s.y[2] - z0 - x)).toBeLessThan(5e-5);
  });
});
