/**
 * LT28-06: ověření systémové simulace proti přesným řešením. Očekávaná čísla jsou uzavřené vzorce (v komentáři), nebo řešení lineární
 * soustavy přes vlastní čísla matice spočítané v numpy mimo tento program (označeno „numpy“), nebo už ověřený výpočet LT28-02 a 03.
 */
import { describe, expect, it } from "vitest";
import { kOf } from "../w28hydro/oil";
import { servoRun, type ServoJob } from "../w28hydro/servo";
import { stroke } from "../w28pneu/sim";
import { solveCircuit } from "../w28obvody/solve";
import { parseCircuitLine } from "../w28obvody/parse";
import { type BodyEl, type El, SysError } from "./model";
import { Sim, simulate } from "./sim";

/** naměřené odchylky pro závěrečnou zprávu: MCAD_ODCHYLKY=1; `size` = rozsah veličiny, když je výsledek blízko nuly */
const note = (what: string, got: number, want: number, size = Math.abs(want)): number => {
  const e = Math.abs(got - want) / size;
  if (process.env.MCAD_ODCHYLKY) process.stderr.write(`ODCHYLKA ${what}: ${got.toPrecision(7)} / ${want.toPrecision(7)} = ${(100 * e).toFixed(5)} %\n`);
  return e;
};
const mass = (name: string, m: number, o: Partial<BodyEl> = {}): El => ({ name, k: "mass", rot: false, m, x0: 0, v0: 0, dry: 0, hold: 0, lo: -Infinity, hi: Infinity, e: 0, tilt: 0, ...o });
const spring = (name: string, a: string, c: number, b?: string): El => ({ name, k: "spring", a, ...(b ? { b } : {}), c, x0: 0, pre: 0 });
const damper = (name: string, a: string, c: number, b?: string): El => ({ name, k: "damper", a, ...(b ? { b } : {}), c, quad: false });
const step = (name: string, v: number, t = 0): El => ({ name, k: "step", v, from: 0, t, dim: "" });
const sum = (name: string, ...s: string[]): El => ({ name, k: "sum", in: s.map((q) => (q[0] === "-" ? { s: q.slice(1), m: -1 as const } : { s: q, m: 1 as const })) });
const pid = (name: string, from: string, P: number, I: number, D = 0, o: object = {}): El => ({ name, k: "pid", in: from, P, I, D, Tf: 0.005, lo: -Infinity, hi: Infinity, ...o });
const run = (els: El[], time: number) => simulate({ els, time });
/** běh se zastávkami: hodnota signálu v zadaných časech */
const at = (els: El[], ref: string, times: number[], tol = 1e-6): number[] => {
  const s = new Sim({ els, time: times[times.length - 1] }, { tol });
  return times.map((t) => (s.advance(t), s.get(ref)));
};

describe("mechanika", () => {
  it("hmota 2 kg, pružina 800 N/m, tlumič 8 N·s/m, skok síly 40 N", () => {
    // ω0 = √(k/m) = 20 rad/s, δ = c/2m = 2, ωd = √396; x = F/k·(1 − e^(−δt)(cos ωd·t + δ/ωd·sin ωd·t))
    const w = Math.sqrt(396);
    const x = (t: number) => 0.05 * (1 - Math.exp(-2 * t) * (Math.cos(w * t) + (2 / w) * Math.sin(w * t)));
    const els = [mass("M", 2), spring("K", "M", 800), damper("B", "M", 8), step("s", 40), { name: "F", k: "force", on: "M", v: "s" } as El];
    const times = [0.05, 0.1, 0.1579, 0.5, 2];
    at(els, "M.x", times).forEach((v, i) => expect(note(`hmota s pružinou a tlumičem, t=${times[i]} s`, v, x(times[i]), 0.05)).toBeLessThan(1e-4));
    const r = run(els, 2);
    // přejezd e^(−δπ/ωd) v čase π/ωd
    expect(note("přejezd", r.sim.max[r.sim.slot("M.x")], 0.05 * (1 + Math.exp((-2 * Math.PI) / w)))).toBeLessThan(1e-4);
    expect(r.balance.err).toBeLessThan(1e-4);
    expect(r.error).toBeLessThan(0.01);
  });
  it("uzavřená soustava: dvě hmoty na pružině bez tlumení, 50 kmitů, energie se neztratí", () => {
    // vlastní kmitočet √(k·(1/m1 + 1/m2)) = √(1000·(1 + 1/4)) = 35,355 rad/s; rychlost 1 m/s na hmotě 1 → těžiště jede 0,2 m/s
    const w = Math.sqrt(1250);
    const T = (50 * 2 * Math.PI) / w;
    const r = run([mass("A", 1, { v0: 1 }), mass("B", 4), spring("K", "A", 1000, "B")], T);
    const g = (n: string) => r.sim.get(n);
    expect(note("dvě hmoty: rychlost A po 50 kmitech", g("A.v"), 1)).toBeLessThan(1e-3);
    expect(note("dvě hmoty: poloha těžiště", (g("A.x") + 4 * g("B.x")) / 5, 0.2 * T)).toBeLessThan(1e-9);
    const E = 0.5 * g("A.v") ** 2 + 2 * g("B.v") ** 2 + 500 * (g("A.x") - g("B.x")) ** 2;
    expect(note("dvě hmoty: energie 0,5 J", E, 0.5)).toBeLessThan(2e-4);
    expect(r.balance.err).toBeLessThan(2e-4);
  });
  it("suché tření: amplituda klesá o 4F/k za kmit a hmota zůstane stát", () => {
    // k = 1000 N/m, F = 5 N, výchozí výchylka 52 mm: každý půlkmit ubere 2F/k = 10 mm → 42, 32, 22, 12, 2 mm; tam pružina 2 N tření nepřetlačí
    const els = [mass("M", 1, { x0: 0.052, dry: 5, hold: 5 }), spring("K", "M", 1000)];
    const half = Math.PI / Math.sqrt(1000);
    expect(note("tření: výchylka po 2 půlkmitech", at(els, "M.x", [2 * half])[0], 0.032)).toBeLessThan(1e-4);
    const r = run(els, 1);
    expect(note("tření: kde zůstane stát", r.sim.get("M.x"), -0.002, 0.052)).toBeLessThan(1e-4);
    expect(r.sim.get("M.v")).toBe(0);
    expect(r.balance.err).toBeLessThan(1e-4);
  });
  it("pád z 1 m s odskokem 0,8: výška po odskoku e²h, čas √(2h/g)(1 + 2e)", () => {
    const g = 9.80665;
    const t1 = Math.sqrt(2 / g);
    const els = [mass("M", 3, { x0: 1, lo: 0, e: 0.8, tilt: Math.PI / 2 })];
    expect(note("odskok: výška", at(els, "M.x", [t1 * 1.8])[0], 0.64)).toBeLessThan(1e-5);
    const r = run(els, 12);
    expect(Math.abs(r.sim.get("M.x"))).toBeLessThan(1e-9);
    expect(r.balance.err).toBeLessThan(1e-4);
  });
  it("převod 10:1 a šroub: hmota a síla se přepočtou na hřídel", () => {
    // J = 2e-4 + 0,05/10² + 40·(0,005/2π)² kg·m²; moment 1 N·m − 200 N·0,005/2π
    const s = 0.005 / (2 * Math.PI);
    const els: El[] = [
      mass("R", 2e-4, { rot: true }), { name: "P", k: "gear", of: "R", r: 0.1, rot: true, m: 0.05, dry: 0 }, { name: "S", k: "gear", of: "R", r: s, rot: false, m: 40, dry: 0 },
      { name: "T", k: "force", on: "R", v: 1 }, { name: "Q", k: "force", on: "S", v: -200 },
    ];
    const want = (1 - 200 * s) / (2e-4 + 0.05 / 100 + 40 * s * s);
    expect(note("převod: zrychlení", at(els, "R.a", [0.1])[0], want)).toBeLessThan(1e-9);
    expect(note("převod: posuv šroubu", at(els, "S.x", [0.1])[0], 0.5 * want * 0.01 * s)).toBeLessThan(1e-6);
  });
  it("pružný doraz: největší stlačení při nárazu v·√(m/k), bez tlumení se odrazí stejně rychle", () => {
    const els: El[] = [mass("M", 2, { v0: 0.5 }), { name: "D", k: "stopper", a: "M", at: 0.1, side: 1, c: 2e5, d: 0 }];
    const r = run(els, 0.5);
    expect(note("pružný doraz: stlačení", r.sim.max[r.sim.slot("M.x")] - 0.1, 0.5 * Math.sqrt(1e-5))).toBeLessThan(2e-3);
    expect(note("pružný doraz: odraz", r.sim.get("M.v"), -0.5)).toBeLessThan(1e-3);
  });
});

describe("řízení", () => {
  const plant: El[] = [mass("M", 2), spring("K", "M", 200), damper("B", "M", 5), { name: "F", k: "force", on: "M", v: "u" }, step("w", 1), sum("e", "w", "-M.x")];
  it("PID s filtrem na soustavě 2. řádu (numpy: vlastní čísla matice 4×4)", () => {
    const want = [[0.02, 0.3022353], [0.05, 0.7224511], [0.1, 0.978502644], [0.2, 0.86053489], [0.5, 0.882215671], [1, 0.976358771]];
    at([...plant, pid("u", "e", 400, 1500, 40)], "M.x", want.map((p) => p[0])).forEach((v, i) => expect(note(`PID na 2. řádu, t=${want[i][0]} s`, v, want[i][1], 1)).toBeLessThan(1e-4));
  });
  it("vzorkovaný PI na soustavě 1. řádu (numpy: přesná diference mezi vzorky)", () => {
    const els: El[] = [step("w", 1), sum("e", "w", "-y"), pid("u", "e", 1.5, 20, 0, { Ts: 0.02 }), { name: "y", k: "tf", in: "u", num: [1], den: [0.1, 1] }];
    const want = [[0.02, 0.3444115691518345], [0.04, 0.5802802823354638], [0.1, 0.9149113221010969], [0.2, 1.014175831596853], [0.5, 1.000886474390766]];
    at(els, "y", want.map((p) => p[0])).forEach((v, i) => expect(note(`vzorkovaný PI, t=${want[i][0]} s`, v, want[i][1], 1)).toBeLessThan(1e-5));
  });
  it("omezení výstupu: integrátor se nenabije (řešení po úsecích)", () => {
    // y' = u, P = 2, I = 1, |u| ≤ 1, žádaná 5. Na mezi z' = e + ½(1 − 2e − z) → z = 1 − e^(−t/2); mez opustí v čase 2(5 − t) + z = 1.
    // Pak e' = −2e − z, z' = e: dvojný kořen −1, řešení e^(−τ)(I + (A + I)τ)
    let t1 = 5;
    for (let k = 0; k < 50; k++) t1 = 5 - Math.exp(-t1 / 2) / 2;
    const [e0, z0] = [5 - t1, 1 - Math.exp(-t1 / 2)];
    const y = (t: number) => (t <= t1 ? t : 5 - Math.exp(-(t - t1)) * (e0 + (t - t1) * (-e0 - z0)));
    const els: El[] = [step("w", 5), sum("e", "w", "-y"), pid("u", "e", 2, 1, 0, { lo: -1, hi: 1 }), { name: "y", k: "int", in: "u", y0: 0, lo: -Infinity, hi: Infinity }];
    const times = [3, 5, 6, 8, 12];
    at(els, "y", times).forEach((v, i) => expect(note(`omezený PI, t=${times[i]} s`, v, y(times[i]), 5)).toBeLessThan(1e-4));
  });
  it("dopravní zpoždění ve zpětné vazbě: y' = w − y(t−1), řešení po krocích", () => {
    // odezva na skok 1: y = Σ (−1)^(n+1)(t − (n−1))^n / n!  pro t > n−1
    const y = (t: number) => {
      let [s, f] = [0, 1];
      for (let n = 1; t > n - 1; n++) (f *= n), (s -= ((-1) ** n * (t - (n - 1)) ** n) / f);
      return s;
    };
    const els: El[] = [step("w", 1), { name: "d", k: "delay", in: "y", T: 1 }, sum("e", "w", "-d"), { name: "y", k: "int", in: "e", y0: 0, lo: -Infinity, hi: Infinity }];
    const times = [0.5, 1.5, 2.5, 5, 10];
    at(els, "y", times).forEach((v, i) => expect(note(`zpoždění, t=${times[i]} s`, v, y(times[i]), 1)).toBeLessThan(1e-4));
  });
  it("relé s hysterezí: perioda kmitání 4·d/v", () => {
    // y' = ±2, přepíná při ±0,1 → pila s rozkmitem ±0,1 a periodou 4·0,1/2 = 0,2 s
    const els: El[] = [{ name: "r", k: "relay", in: "y", on: 0.1, off: -0.1, hi: -2, lo: 2 }, { name: "y", k: "int", in: "r", y0: 0, lo: -Infinity, hi: Infinity }];
    expect(note("relé: největší hodnota", run(els, 1.99).sim.max[1], 0.1)).toBeLessThan(1e-6);
    // po 0,05 s je poprvé nahoře, pak každých 0,2 s
    expect(note("relé: po 9 periodách", at(els, "y", [0.05 + 1.8 + 0.1])[0], -0.1)).toBeLessThan(1e-6);
  });
  it("přenos 2. řádu, derivace s filtrem, integrál, omezení strmosti, tabulka a číslicový přenos", () => {
    const sine: El = { name: "u", k: "sine", a: 1, f: 1, off: 0, ph: 0, dim: "" };
    const w = 2 * Math.PI;
    // derivace: ustálená amplituda ω/√(1 + (ωT)²)
    const d = new Sim({ els: [sine, { name: "d", k: "der", in: "u", T: 0.05 }], time: 3 });
    d.advance(3);
    expect(note("derivace s filtrem: amplituda", d.max[1], w / Math.hypot(1, w * 0.05))).toBeLessThan(1e-3);
    // (s + 3)/(s² + 3s + 2) na skok: 1,5 − 2e^(−t) + 0,5e^(−2t)
    expect(note("obecný přenos", at([step("u", 1), { name: "y", k: "tf", in: "u", num: [1, 3], den: [1, 3, 2] }], "y", [0.7])[0], 1.5 - 2 * Math.exp(-0.7) + 0.5 * Math.exp(-1.4))).toBeLessThan(1e-5);
    expect(at([step("u", 1), { name: "y", k: "slew", in: "u", rate: 2 }], "y", [0.25])[0]).toBeCloseTo(0.5, 4);
    expect(at([{ name: "u", k: "ramp", v: 3, from: 0, T: 3, t: 0, dim: "" }, { name: "y", k: "table", in: "u", pts: [[0, 0], [1, 10], [2, 0]] }], "y", [0.5, 1.5, 3])).toEqual([expect.closeTo(5, 9), expect.closeTo(5, 9), 0]);
    expect(at([{ name: "u", k: "const", v: 0.25, dim: "" }, { name: "v", k: "const", v: 0.5, dim: "" }, { name: "y", k: "map", a: "u", b: "v", xs: [0, 1], ys: [0, 1], z: [[0, 4], [8, 20]] }], "y", [1])[0]).toBeCloseTo(6, 9);
    // y[k] = 0,5·y[k−1] + 0,5·u[k]: po 5 vzorcích (k = 0…4) 1 − 0,5⁵
    expect(at([step("u", 1), { name: "y", k: "ztf", in: "u", num: [0.5], den: [1, -0.5], Ts: 0.1 }], "y", [0.45])[0]).toBeCloseTo(1 - 0.5 ** 5, 9);
  });
  it("logika: paměť, časovač, stavy, přepínač, vůle", () => {
    const ramp: El = { name: "u", k: "ramp", v: 10, from: 0, T: 10, t: 0, dim: "" };
    const cmp = (name: string, a: string, op: ">" | "<", b: number): El => ({ name, k: "cmp", a, op, b });
    const els: El[] = [ramp, cmp("a", "u", ">", 2), cmp("b", "u", ">", 4), { name: "m", k: "latch", set: "a", reset: "b" }, { name: "t", k: "timer", in: "a", T: 1.5 }, { name: "n", k: "not", in: "b" }, { name: "x", k: "and", in: ["a", "n"] },
      { name: "s", k: "states", from: 0, jumps: [{ a: 0, b: 1, when: "a" }, { a: 1, b: 2, after: 0.5 }, { a: 2, b: 5, when: "b" }] }, { name: "p", k: "switch", c: "x", a: 7, b: "u" }, { name: "h", k: "play", in: "u", d: 1 }];
    const s = new Sim({ els, time: 10 });
    const see = (t: number) => (s.advance(t), ["a", "b", "m", "t", "x", "s", "p"].map((k) => s.get(k)));
    expect(see(1.9)).toEqual([0, 0, 0, 0, 0, 0, expect.closeTo(1.9, 9)]);
    expect(see(2.1)).toEqual([1, 0, 1, 0, 1, 1, 7]);
    expect(see(3.4)).toEqual([1, 0, 1, 0, 1, 2, 7]);
    expect(see(3.6)).toEqual([1, 0, 1, 1, 1, 2, 7]);
    expect(see(4.1)).toEqual([1, 1, 0, 1, 0, 5, expect.closeTo(4.1, 9)]);
    expect(s.get("h")).toBeCloseTo(3.6, 9);
  });
});

describe("algebraická smyčka", () => {
  const loop = (K: number): El[] => [{ name: "u", k: "const", v: 3, dim: "" }, sum("e", "u", "-y"), { name: "y", k: "gain", in: "e", K, off: 0 }];
  it("záporná zpětná vazba se vyřeší přesně: y = K·u/(1 + K)", () => {
    const s = new Sim({ els: loop(50), time: 1 });
    s.advance(1);
    expect(note("algebraická smyčka", s.get("y"), 150 / 51)).toBeLessThan(1e-12);
    expect(s.loops).toEqual([{ names: ["e", "y"], gain: expect.closeTo(-50, 6) }]);
  });
  it("kladná zpětná vazba se zesílením 1 a víc se odmítne a řekne proč", () => {
    for (const K of [-1, -2]) expect(() => new Sim({ els: loop(K), time: 1 })).toThrow(/smyčka.*zesílení 1/);
    // s omezením má tři řešení
    const many: El[] = [sum("e", "y", "y"), { name: "y", k: "limit", in: "e", lo: -1, hi: 1 }];
    expect(() => new Sim({ els: many, time: 1 })).toThrow(SysError);
  });
  it("zrychlení hmoty řídí sílu na ni: m·a = F0 − k·a", () => {
    const els: El[] = [mass("M", 2), { name: "u", k: "gain", in: "M.a", K: -3, off: 10 }, { name: "F", k: "force", on: "M", v: "u" }];
    expect(note("smyčka přes zrychlení", at(els, "M.a", [0.1])[0], 2)).toBeLessThan(1e-9);
  });
});

describe("propojení oborů", () => {
  const net = (s: string) => parseCircuitLine(`obvod ${s}`)!.net;
  const drive: El[] = [
    step("w", 100), sum("e", "w", "-M.v"), pid("u", "e", 0.2, 10),
    { name: "M", k: "motor", net: net("U1 A 0 1 V; M1 A 0 dc R 0.5 L 1 mH k 0.05 J 1e-4"), ctl: { U1: "u" } },
    step("z", -0.1, 0.1), { name: "Z", k: "force", on: "M", v: "z" },
  ];
  it("pohon se stejnosměrným motorem a PI regulací otáček, zátěž 0,1 N·m v čase 0,1 s (numpy: vlastní čísla matice 3×3)", () => {
    const want: [number, number, number][] = [[0.002, 14.66148171, 24.63330629], [0.005, 55.89907859, 25.91267961], [0.01, 96.70071676, 7.15712931], [0.02, 99.78350427, -0.8081274], [0.05, 99.6717973, 0.030890793], [0.102, 98.10539236, 0.36651692], [0.11, 96.27088855, 2.30834518], [0.13, 98.73696401, 2.11909243]];
    const t = want.map((p) => p[0]);
    at(drive, "M.v", t).forEach((v, i) => expect(note(`pohon: otáčky, t=${t[i]} s`, v, want[i][1], 100)).toBeLessThan(1e-4));
    at(drive, "M.i", t).forEach((v, i) => expect(note(`pohon: proud, t=${t[i]} s`, v, want[i][2], 26)).toBeLessThan(1e-4));
    const r = run(drive, 0.4);
    // moment zátěže se vrátí do proudu: i = M/k = 2 A
    expect(note("pohon: proud pod zátěží", r.sim.get("M.i"), 2)).toBeLessThan(2e-3);
    expect(r.balance.err).toBeLessThan(1e-4);
  });
  it("obvod RLC a motor v obvodu dají totéž jako příkaz obvod (LT28-04)", () => {
    const text = "U1 A 0 24 V; R1 A B 2; L1 B C 5 mH; C1 C 0 200 uF; M1 C 0 dc R 1 L 2 mH k 0.06 J 2e-5 zátěž 0.05 Nm; čas 50 ms";
    const n = net(text);
    const ref = solveCircuit(n, {}).run!;
    const s = new Sim({ els: [{ name: "O", k: "circuit", net: n, ctl: {} }], time: 0.05 });
    s.advance(0.05);
    const k = ref.t.length - 1;
    expect(note("motor v obvodu: otáčky proti LT28-04", s.get("O.M1.v"), ref.x[k][ref.q.speed.get("M1")!])).toBeLessThan(1e-4);
    expect(note("motor v obvodu: napětí uzlu C proti LT28-04", s.get("O.u.C"), ref.x[k][ref.q.at.get("C")!])).toBeLessThan(1e-4);
    const r = run([{ name: "O", k: "circuit", net: n, ctl: {} }], 0.05);
    expect(r.balance.err).toBeLessThan(1e-4);
  });
  const c = { D: 0.063, d: 0.036, stroke: 0.4, mass: 500, valve: { k: 0 }, servo: { k: kOf(40 / 6e4, 35e5), f: 60, zeta: 0.7 } };
  const s = { p: 160e5, q: 40 / 6e4, etaV: 0.95, etaM: 0.92 };
  const oil = { K: 1.4e9, air: 0.01, rho: 860, mu: 0.04 };
  it("hydraulické servo se zpětnou vazbou: stejný průběh jako LT28-02, když regulátor nahradí jeho zesílení", async () => {
    const { freeSpeed } = await import("../w28hydro/sim");
    const job: ServoJob = { c, s, oil, from: 0.1, to: 0.3, gain: 15 };
    const ref = servoRun(job, {}, 1e-5);
    const K = 15 / freeSpeed(c, c.servo.k, s.p, "out");
    const els: El[] = [{ name: "w", k: "const", v: 0.3, dim: "m" }, sum("e", "w", "-V.x"), pid("u", "e", K, 0), { name: "V", k: "hydro", c, s, oil, u: "u", x0: 0.1 }];
    const pts = [0.1, 0.2, 0.3, 0.4, 0.6].map((t) => ref.samples.reduce((a, q) => (Math.abs(q.t - t) < Math.abs(a.t - t) ? q : a)));
    at(els, "V.x", pts.map((q) => q.t)).forEach((v, i) => expect(note(`hydraulické servo, t=${pts[i].t.toFixed(3)} s`, v, pts[i].x, 0.2)).toBeLessThan(1e-3));
    const r = run(els, 1);
    expect(note("servo: bilance energie", 1 + r.balance.err, 1)).toBeLessThan(2e-3);
  });
  it("síla zátěže se vrátí do tlaku: Δp·A = síla na stojícím i jedoucím pístu", () => {
    const K = 8;
    const els: El[] = [{ name: "w", k: "const", v: 0.2, dim: "m" }, sum("e", "w", "-V.x"), pid("u", "e", K, 0), { name: "V", k: "hydro", c: { ...c, friction: { dry: 0, visc: 30000 } }, s, oil, u: "u", x0: 0.2 }, step("f", -20000, 0.5), { name: "Z", k: "force", on: "V", v: "f" }];
    const q = new Sim({ els, time: 4 });
    q.advance(0.5);
    const before = q.get("V.F");
    q.advance(4);
    expect(note("servo: tlak nese zátěž 20 kN", q.get("V.F") - before, 20000)).toBeLessThan(2e-3);
    expect(q.get("V.x")).toBeLessThan(0.2);
  });
  it("pneumatický válec: doba zdvihu jako LT28-03", () => {
    const cyl = { D: 0.032, d: 0.012, stroke: 0.2, mass: 5, valve: { C: 2e-8, b: 0.3 } };
    const ref = stroke(cyl, { p: 6e5 }, { way: "out", tol: 1e-5 });
    const q = new Sim({ els: [step("u", 1), { name: "P", k: "pneu", c: cyl, s: { p: 6e5 }, u: "u", x0: 0, prop: false }, { name: "k", k: "cmp", a: "P.x", op: ">", b: 0.2 - 1e-9 }], time: 2 });
    q.advance(2);
    expect(note("pneumatický zdvih proti LT28-03", q.tmax[q.slot("k")], ref.time!)).toBeLessThan(2e-3);
    expect(note("vzduch: bilance energie", 1 + q.balance().err, 1)).toBeLessThan(2e-3);
  });
  it("krokování zvenčí dá totéž co jeden běh; vlastní model dostává signály a tlačí na těleso", () => {
    // vlastní model: síla −c·v jako tlumič; náhradou za prvek tlumič se nesmí nic změnit
    const own: El[] = [mass("M", 2), spring("K", "M", 800), { name: "u", k: "input", v: 40, dim: "N" }, { name: "F", k: "force", on: "M", v: "u" },
      { name: "L", k: "model", in: ["M.v"], make: () => ({ y0: [0], scale: [1], direct: true, outputs: [{ key: "F", dim: "N" }], out: (_t, _y, u, to) => void (to[0] = -8 * u[0]), rate: (_t, _y, u, dy) => void (dy[0] = 8 * u[0] ** 2) }) },
      { name: "G", k: "force", on: "M", v: "L.F" }];
    const s1 = new Sim({ els: own, time: 0 }, { tol: 1e-6 });
    for (let i = 1; i <= 100; i++) s1.advance(i * 0.005);
    const w = Math.sqrt(396);
    const x = (t: number) => 0.05 * (1 - Math.exp(-2 * t) * (Math.cos(w * t) + (2 / w) * Math.sin(w * t)));
    expect(note("krokování zvenčí", s1.get("M.x"), x(0.5), 0.05)).toBeLessThan(1e-4);
    s1.set("u", 0);
    s1.advance(6);
    expect(Math.abs(s1.get("M.x"))).toBeLessThan(1e-6);
  });
});
