/**
 * LT28-02: ověření hydrauliky v čase proti vzorcům. Očekávaná čísla jsou uzavřené vzorce z mechaniky tekutin a řízení odvozené mimo
 * program (v komentáři) nebo jiný program (Darcy a Colebrook z `potrubí`), ne výsledek téhož kódu.
 */
import { describe, expect, it } from "vitest";
import { PATM } from "../w28pneu/air";
import { solveTime } from "../w28pneu/solve";
import { solvePipe } from "../w28potrubi/flow";
import { drain, given, type AccIn } from "./accu";
import { OilNet } from "./net";
import { drag, hole, kOf, modulus, orifice, ratio, type Oil } from "./oil";
import { servoRun, type ServoJob } from "./servo";
import { build, course, heatOf, moving, naturalHz, ownMass, stroke, type HydRam, type Power } from "./sim";
import { hammer, solveSurge } from "./surge";

const off = (got: number, want: number) => Math.abs(got / want - 1);
/** naměřené odchylky pro závěrečnou zprávu: MCAD_ODCHYLKY=1 */
const note = (what: string, got: number, want: number): number => {
  const e = off(got, want);
  if (process.env.MCAD_ODCHYLKY) process.stderr.write(`ODCHYLKA ${what}: ${got.toPrecision(6)} / ${want.toPrecision(6)} = ${(100 * e).toFixed(3)} %\n`);
  return e;
};
/** tuhý olej bez vzduchu a běžný olej */
const PURE: Oil = { K: 1.4e9, air: 0, rho: 860, mu: 0.04 };
const OIL: Oil = { ...PURE, air: 0.01 };
/** píst 63/36: A 31,1725 cm², mezikruží 20,9937 cm² */
const A = (Math.PI * 0.063 ** 2) / 4;
const B = A - (Math.PI * 0.036 ** 2) / 4;
const Q = 40 / 60_000;
const P = 160e5;
const pump: Power = { p: P, q: Q, etaV: 0.95, etaM: 0.92 };
const ram = (o: Partial<HydRam> = {}): HydRam => ({ D: 0.063, d: 0.036, stroke: 0.4, friction: { dry: 0 }, valve: { k: kOf(Q, 5e5) }, ...o });

describe("olej", () => {
  it("modul pružnosti se vzduchem: 1/E = 1/K + x/(n·p), x = podíl bublin při tlaku p; při 1 bar rozhoduje vzduch", () => {
    // při 101,3 bar abs. a 1 % vzduchu: bubliny 0,01·100^(−1/1,4) = 3,728e-4 objemu, olej (1−0,01)·e^(−10 MPa/1,4 GPa) = 0,98296
    const p = 100 * PATM;
    const gas = 0.01 * 100 ** (-1 / 1.4);
    const liquid = 0.99 * Math.exp(-(99 * PATM) / 1.4e9);
    const want = (liquid + gas) / (liquid / 1.4e9 + gas / (1.4 * p));
    expect(note("modul se vzduchem při 100 bar", modulus(OIL, p), want)).toBeLessThan(1e-9);
    // derivace je derivací objemu (středová diference)
    expect(off(ratio(OIL, p)[1], (ratio(OIL, p + 1e3)[0] - ratio(OIL, p - 1e3)[0]) / 2e3)).toBeLessThan(1e-5);
    expect(modulus(OIL, PATM)).toBeLessThan(0.02e9);
    expect(off(modulus(PURE, 200e5), 1.4e9)).toBeLessThan(1e-3);
  });
  it("clona Q = cd·A·√(2Δp/ρ); ztráta v trubce proti programu potrubí (laminárně i turbulentně)", () => {
    // ⌀3, cd 0,7, 100 bar, 860 kg/m³: 7,0686e-6 · 0,7 · √(2e7/860) = 7,5456e-4 m³/s = 45,27 l/min
    expect(note("clona ⌀3 při 100 bar", orifice(hole(0.003, 0.7, 860), 1e7) * 60_000, 45.27)).toBeLessThan(2e-4);
    for (const [d, q] of [[0.012, 20 / 60_000], [0.01, 120 / 60_000]] as const) {
      const pipe = solvePipe({ fluid: { kind: "liquid", rho: 860, mu: d === 0.012 ? 0.04 : 0.01 }, sections: [{ d, l: 5, rise: 0, eps: 1.5e-6, fittings: [] }], q: { v: q } });
      expect(note(`ztráta v trubce ⌀${d * 1000}, Re ${Math.round(pipe.sections[0].re)}`, drag({ ...PURE, mu: d === 0.012 ? 0.04 : 0.01 }, { d, l: 5 }, q), pipe.friction), `${d}`).toBeLessThan(0.001);
    }
  });
});

describe("válec se zátěží", () => {
  it("rychlost danou čerpadlem v = Q/A a tlaky podle rovnováhy sil", () => {
    // 40 l/min na 31,17 cm²: v = 0,21387 m/s; A·pa = F + B·pb, pb = (B·v/k)²
    const F = 30_000;
    const r = stroke(ram({ load: { f: F, pull: false } }), { ...pump, etaV: 1 }, PURE, { way: "out", tol: 1e-5 });
    const v = Q / A;
    const mid = r.samples.filter((s) => s.x > 0.25 && s.x < 0.38);
    const mean = (f: (s: (typeof mid)[number]) => number) => mid.reduce((a, s) => a + f(s), 0) / mid.length;
    expect(note("rychlost vysouvání 63/36, 40 l/min", mean((s) => s.v), v)).toBeLessThan(0.02);
    const k = kOf(Q, 5e5);
    const pb = ((B * v) / k) ** 2;
    expect(note("tlak pod pístem při 30 kN", mean((s) => s.pa) - PATM, (F + B * pb) / A)).toBeLessThan(0.02);
    // celý zdvih: 0,4 m / 0,21387 m/s = 1,870 s, rozjezd a stlačení oleje přidají jen setiny
    expect(note("doba zdvihu 400 mm", r.time!, 0.4 / v)).toBeLessThan(0.02);
  });
  it("rychlost danou rozvaděčem při stálém tlaku: v = k·√((p·A − F)/(A³ + B³)) a zpět v = k·√((p·B − F)/(A³ + B³))", () => {
    const k = kOf(Q, 20e5);
    const big: Power = { p: P, q: 10 * Q, comp: true, etaV: 1, etaM: 1, tau: 1e-3 };
    for (const way of ["out", "in"] as const) {
      const F = 15_000;
      const r = stroke(ram({ valve: { k }, load: { f: F, pull: way === "in" } }), big, PURE, { way, tol: 1e-5 });
      // regulátor drží při malém odběru tlak p·(1 − 5 % · Q/Qmax)
      const s = way === "out" ? A : B;
      let v = 0;
      for (let i = 0; i < 20; i++) v = k * Math.sqrt((P * (1 - (0.05 * v * s) / (10 * Q)) * s - F) / (A ** 3 + B ** 3));
      const mid = r.samples.filter((q) => q.x > 0.15 && q.x < 0.25);
      expect(note(`rychlost přes rozvaděč, ${way}`, Math.abs(mid.reduce((a, q) => a + q.v, 0) / mid.length), v), way).toBeLessThan(0.02);
    }
  });
  it("netěsnost pístu: při stojícím pístu teče q = c·Δp; svislé břemeno 2000 kg potřebuje k rozjezdu m·g/A", () => {
    const leak = 0.5 / 60_000 / P;
    const r = stroke(ram({ leak, load: { f: 60_000, pull: false } }), pump, PURE, { way: "out" });
    expect(r.done).toBe(false);
    // 60 kN / 31,17 cm² = 192 bar > 160 bar
    const up = stroke(ram({ mass: 2000, angle: 90 }), { ...pump, etaV: 1 }, PURE, { way: "out", tol: 1e-5 });
    const mid = up.samples.filter((s) => s.x > 0.25 && s.x < 0.38);
    const pb = ((B * (Q / A)) / kOf(Q, 5e5)) ** 2;
    const m = 2000 + ownMass(ram());
    expect(note("tlak pod pístem při zvedání 2000 kg", mid.reduce((a, s) => a + s.pa, 0) / mid.length - PATM, (m * 9.80665 + B * pb) / A)).toBeLessThan(0.02);
  });
  it("bilance oleje a energie: součet objemu na zaokrouhlení, příkon = práce + teplo + uložená energie", () => {
    const full = ram({ friction: undefined, mass: 500, angle: 30, load: { f: 10_000, pull: false }, leak: 1e-13, line: { d: 0.012, l: 3, hose: true }, throttle: { out: kOf(Q, 30e5), in: kOf(Q, 30e5) }, cushion: { l: 0.02, out: kOf(Q, 5e5) / 15, in: kOf(Q, 5e5) / 15 } });
    for (const s of [pump, { ...pump, comp: true }, { ...pump, q: Q / 3, acc: { V: 0.01, p0: 90e5 } }]) for (const way of ["out", "in"] as const) {
      const r = stroke(full, s, OIL, { way });
      expect(r.done).toBe(true);
      expect(r.leakOil, "olej").toBeLessThan(1e-9);
      if (process.env.MCAD_ODCHYLKY) process.stderr.write(`BILANCE ${way}${s.comp ? " regulace" : s.acc ? " akumulátor" : ""}: olej ${r.leakOil.toExponential(1)}, energie ${r.leakEnergy.toExponential(1)}\n`);
      expect(r.leakEnergy, "energie").toBeLessThan(1e-3);
      expect(heatOf(r.energy)).toBeGreaterThan(0);
    }
    // práce proti odporu a tíze: 10 kN·0,4 m + m·g·sin 30°·0,4 m
    const up = stroke(full, pump, OIL, { way: "out" });
    expect(note("užitečná práce zdvihu", up.energy.work, (10_000 + moving(full) * 9.80665 * 0.5) * 0.4)).toBeLessThan(0.002);
    // stojící válec, stálé čerpadlo: příkon = p·Q/(ηv·ηm) = 160e5 · 6,667e-4 / (0,95 · 0,92) = 12,20 kW
    expect(note("příkon čerpadla přes přepouštěcí ventil", up.idle, (P * Q) / (0.95 * 0.92))).toBeLessThan(0.01);
  });
});

describe("akumulátor", () => {
  // 10 l, plnicí 90 bar, nabito 160 bar, do 100 bar přetlaku
  const q: AccIn = { V: 0.01, p0: 90e5, from: 160e5, to: 100e5, oil: PURE };
  const [p0, p1, p2] = [90e5 + PATM, 160e5 + PATM, 100e5 + PATM];
  it("vydaný objem: izotermicky V0·p0·(1/p2 − 1/p1), adiabaticky V0·(p0/p1)·((p1/p2)^(1/1,4) − 1)", () => {
    expect(note("akumulátor izotermicky", given(q, 1), 0.01 * p0 * (1 / p2 - 1 / p1))).toBeLessThan(1e-9);
    expect(note("akumulátor adiabaticky", given(q, 1.4), 0.01 * (p0 / p1) * ((p1 / p2) ** (1 / 1.4) - 1))).toBeLessThan(1e-9);
  });
  it("vyprázdnění clonou ⌀5: t = V1·p1^(1/n)/(n·k·s)·(p2^(−s) − p1^(−s)), s = 1/n + 1/2 (proti nulovému tlaku); s protitlakem číselný integrál", () => {
    const k = hole(0.005, 0.7, 860);
    const V1 = (0.01 * p0) / p1;
    for (const n of [1, 1.4]) {
      const s = 1 / n + 0.5;
      const exact = ((V1 * p1 ** (1 / n)) / (n * k * s)) * (p2 ** -s - p1 ** -s);
      expect(note(`vyprázdnění akumulátoru, n ${n}, do nuly`, drain({ ...q, k }, n, 1).time!, exact)).toBeLessThan(0.02);
      const back = 20e5 + PATM;
      let t = 0;
      const N = 20_000;
      for (let i = 0; i < N; i++) {
        const p = p2 + ((i + 0.5) / N) * (p1 - p2);
        t += ((V1 * (p1 / p) ** (1 / n)) / (n * p) / (k * Math.sqrt(p - back))) * ((p1 - p2) / N);
      }
      expect(note(`vyprázdnění akumulátoru, n ${n}, proti 20 bar`, drain({ ...q, k, back: 20e5 }, n).time!, t)).toBeLessThan(0.02);
    }
  });
  it("válec jen z akumulátoru: píst 63 zdvih 400 odebere 1,247 l, tlak klesne podle polytropy", () => {
    const s: Power = { p: P, q: Q / 1000, etaV: 1, etaM: 1, acc: { V: 0.01, p0: 90e5 } };
    const r = stroke(ram(), s, PURE, { way: "out", tol: 1e-5 });
    const V1 = (0.01 * p0) / p1;
    const last = r.samples.find((x) => x.t >= r.time!)!;
    expect(note("tlak akumulátoru po zdvihu", last.ps, p1 * (V1 / (V1 + A * 0.4)) ** 1.4)).toBeLessThan(0.005);
  });
});

describe("vlastní kmity", () => {
  it("válec na dvou sloupcích oleje: f = √(K·(A²/Va + B²/Vb)/m)/2π", () => {
    const c = ram({ mass: 500, dead: 2e-5, valve: { k: kOf(Q, 5e5), center: "closed" } });
    for (const x of [0.1, 0.2, 0.3]) {
      const p = build([{ spec: c, side: "in", from: x }], pump, PURE);
      p.cyl[0].spool.set(-1, [0, 0, 0, 0]);
      const sl = p.net.slides[0];
      const y0 = Float64Array.from(p.net.y0);
      // obě komory na 80 bar síly v rovnováze, počáteční rychlost 10 mm/s
      const pa = 80e5 + PATM;
      const pb = (pa * A - PATM * (A - B)) / B;
      const even = new OilNet(PURE, P);
      for (const [node, press, vol] of [[p.cyl[0].a, pa, 2e-5 + A * x], [p.cyl[0].b, pb, 2e-5 + B * (0.4 - x)]] as const) y0[p.net.nodes[node].i] = even.y0[even.nodes[even.volume(vol, press)].i];
      y0[sl.i + 1] = 0.01;
      sl.dir = 1;
      const zero: number[] = [];
      let was = 1;
      solveTime(p.net, y0, 0, 0.2, { tol: 1e-5, hmax: 2e-4, step: (t, y) => { if (sl.dir && sl.dir !== was) { zero.push(t); was = sl.dir; } return zero.length > 8; } });
      const f = (zero.length - 1) / (zero.at(-1)! - zero[0]) / 2;
      const m = 500 + ownMass(c);
      const want = Math.sqrt((1.4e9 * (A ** 2 / (2e-5 + A * x) + B ** 2 / (2e-5 + B * (0.4 - x)))) / m) / (2 * Math.PI);
      expect(note(`vlastní frekvence válce v ${x * 1000} mm [Hz]`, f, want)).toBeLessThan(0.01);
      expect(off(naturalHz(c, PURE, x, 80e5), want)).toBeLessThan(0.002);
    }
  });
  it("sloupec oleje v trubce proti objemu: f = √(S·K/(ρ·l·V))/2π", () => {
    const net = new OilNet({ ...PURE, mu: 1e-6 }, P);
    const src = net.fixed(100e5);
    const v = net.volume(5e-4, 99e5);
    net.pipe(src, v, { d: 0.012, l: 2 });
    const t: number[] = [];
    let was = 0;
    solveTime(net, net.y0, 0, 0.1, { tol: 1e-5, hmax: 1e-4, step: (time, y) => { net.read(y); const s = Math.sign(net.nodes[v].p - 100e5); if (was && s && s !== was) t.push(time); if (s) was = s; return t.length > 10; } });
    const f = (t.length - 1) / (t.at(-1)! - t[0]) / 2;
    expect(note("kmity sloupce v trubce [Hz]", f, Math.sqrt(((Math.PI * 0.012 ** 2) / 4) * 1.4e9 / (860 * 2 * 5e-4)) / (2 * Math.PI))).toBeLessThan(0.01);
  });
});

describe("tlakový ráz", () => {
  // ⌀12, 40 l/min: v = 5,8946 m/s; a = √(1,4e9/860) = 1275,9 m/s; Δp = ρ·a·v = 64,68 bar
  const thin: Oil = { ...PURE, mu: 0 };
  const tube = { d: 0.012, l: 10 };
  it("náhlé zavření podle Žukovského Δp = ρ·a·v, návrat vlny 2L/a, perioda 4L/a", () => {
    const r = solveSurge({ tube, q: Q, p: 100e5, close: 0, oil: thin });
    expect(note("Žukovskij, ráz [bar]", (r.peak - 100e5) / 1e5, 64.68)).toBeLessThan(0.005);
    expect(note("návrat vlny [ms]", r.echo * 1000, 15.676)).toBeLessThan(0.001);
    // tlak u ventilu: +Δp do 2L/a, −Δp do 4L/a (podtlak nenastane, 100 > 64,7 bar)
    const at = (t: number) => r.samples.reduce((a, s) => (Math.abs(s.t - t) < Math.abs(a.t - t) ? s : a)).p / 1e5 - 100;
    expect(note("tlak po odrazu [bar]", at(0.0235), -64.68)).toBeLessThan(0.01);
    expect(note("tlak po periodě [bar]", at(0.0392), 64.68)).toBeLessThan(0.01);
  });
  it("poddajná stěna: a = √(K/ρ)/√(1 + K·d/(E·s)); ocel 12×1,5: 1/√1,05333", () => {
    const r = solveSurge({ tube: { ...tube, wall: 0.0015 }, q: Q, p: 100e5, close: 0, oil: thin });
    expect(note("rychlost vlny v ocelové trubce [m/s]", r.a, 1275.9 / Math.sqrt(1 + (1.4e9 * 0.012) / (2.1e11 * 0.0015)))).toBeLessThan(0.001);
  });
  it("zavření do 2L/a dá plný ráz; pomalé podle Allieviho (tuhý sloupec): Δp/p0 = N/2 + √(N²/4 + N), N = (ρLv/(p0·T))²", () => {
    const full = hammer({ tube, q: Q, p: 100e5, close: 0.012, oil: thin });
    expect(note("zavření za 12 ms < 2L/a [bar]", (full.peak - 100e5) / 1e5, 64.68)).toBeLessThan(0.02);
    const T = 0.4;
    const N = ((860 * 10 * (Q / ((Math.PI * 0.012 ** 2) / 4))) / (20e5 * T)) ** 2;
    const slow = hammer({ tube, q: Q, p: 20e5, close: T, oil: thin });
    expect(note("zavření za 400 ms, Allievi [bar]", (slow.peak - 20e5) / 1e5, 20 * (N / 2 + Math.sqrt(N * N / 4 + N)))).toBeLessThan(0.05);
  });
  it("soustava se sloupcem oleje a pružnými objemy dá při pomalejším zavření podobný ráz jako charakteristiky; bezpečná doba zavření dovolený tlak dodrží", () => {
    const r = solveSurge({ tube, q: Q, p: 100e5, close: 0.005, limit: 130e5, oil: OIL });
    expect(r.checks[0].state).toBe("bad");
    expect(r.safe!).toBeGreaterThan(r.echo);
    expect(hammer({ tube, q: Q, p: 100e5, close: r.safe!, oil: OIL }).peak).toBeLessThan(131e5);
    expect(hammer({ tube, q: Q, p: 100e5, close: r.safe! * 0.9, oil: OIL }).peak).toBeGreaterThan(130e5);
  });
});

describe("servo se zpětnou vazbou polohy", () => {
  /** souměrný válec bez tření a zátěže, silné čerpadlo: ventil je přesně rychlostní člen; netěsnost mezi komorami tlumí kmity oleje (ζ asi 0,16) */
  const job = (gain: number, f: number, o: Partial<ServoJob> = {}): ServoJob => ({
    c: { D: 0.063, d: 0.001, stroke: 0.4, friction: { dry: 0 }, dead: 2e-5, mass: 10, leak: 1.5e-10, valve: { k: 0 }, servo: { k: kOf(Q, 35e5), f, zeta: 0.7 } },
    s: { p: P, q: 20 * Q, comp: true, etaV: 1, etaM: 1, tau: 1e-3 }, oil: PURE, from: 0.19, to: 0.2, gain, ...o,
  });
  const at = (s: { t: number; x: number }[], t: number): number => {
    const i = s.findIndex((q) => q.t >= t);
    const [a, b] = [s[i - 1], s[i]];
    return a.x + ((b.x - a.x) * (t - a.t)) / (b.t - a.t);
  };
  it("rychlý ventil: x = xž − Δ·e^(−Kv·t) (smyčka 1. řádu)", () => {
    const r = servoRun(job(10, 300), {}, 1e-5);
    for (const t of [0.05, 0.1, 0.2, 0.3]) expect(note(`servo 1. řádu v ${t} s, ujeto [mm]`, 1000 * (at(r.samples, t) - 0.19), 10 * (1 - Math.exp(-10 * t))), `${t}`).toBeLessThan(0.02);
    expect(Math.abs(r.error)).toBeLessThan(2e-5);
  });
  it("pomalý ventil: x‴ + 2ζω·x″ + ω²·x′ + ω²·Kv·(x − xž) = 0 (smyčka 3. řádu), mez stability Kv = 2ζω", () => {
    const w = 2 * Math.PI * 10;
    const K = 0.5 * 2 * 0.7 * w;
    const r = servoRun(job(K, 10, { from: 0.198 }), {}, 1e-5);
    // přesné řešení lineární soustavy mocninnou řadou e^(Mt) po krocích 1 ms
    const step = (v: number[], h: number): number[] => {
      let term = v;
      const sum = [...v];
      for (let k = 1; k < 20; k++) {
        term = [term[1], term[2], -w * w * K * term[0] - w * w * term[1] - 2 * 0.7 * w * term[2]].map((q) => (q * h) / k);
        sum.forEach((_, i) => (sum[i] += term[i]));
      }
      return sum;
    };
    let y = [-2, 0, 0];
    const exact: number[] = [0];
    for (let k = 1; k <= 200; k++) exact.push((y = step(y, 1e-3))[0] + 2);
    let worst = 0;
    for (let k = 20; k <= 200; k += 5) worst = Math.max(worst, Math.abs(1000 * (at(r.samples, k / 1000) - 0.198) - exact[k]));
    if (process.env.MCAD_ODCHYLKY) process.stderr.write(`ODCHYLKA servo 3. řádu: největší ${worst.toFixed(3)} mm ze skoku 2 mm\n`);
    expect(worst).toBeLessThan(0.04);
    // nad mezí 2ζω = 87,96 1/s kmitá, pod ní se uklidní
    expect(servoRun(job(0.8 * 2 * 0.7 * w, 10)).sway).toBe(false);
    expect(servoRun(job(1.25 * 2 * 0.7 * w, 10)).sway).toBe(true);
  });
  it("tuhost oleje: s rychlým ventilem a těžkou hmotou rozhodne válec, mez Kv = 2ζω0", () => {
    const m = 20_000;
    const Ac = (Math.PI * 0.063 ** 2) / 4;
    const V = 2e-5 + Ac * 0.2;
    const w0 = Math.sqrt((2 * 1.4e9 * Ac ** 2) / (V * m));
    // útlum z netěsnosti c mezi komorami a hran v nule (0,2 % na každé straně): ζ = (K/V)·(2c + Kc)/(2ω0), Kc = 2·(0,002·k)/(2√(p/2))
    const k = kOf(Q, 35e5);
    const Kc = (2 * 0.002 * k) / (2 * Math.sqrt(P / 2));
    const leak = (0.1 * w0 * V) / 1.4e9;
    const z = ((1.4e9 / V) * (Kc + 2 * leak)) / (2 * w0);
    const limit = 2 * z * w0;
    const heavy = (g: number) => servoRun({ ...job(g, 200), c: { ...job(g, 200).c, mass: m, leak } });
    if (process.env.MCAD_ODCHYLKY) process.stderr.write(`mez zesílení válce: ${limit.toFixed(2)} 1/s, ω0 ${w0.toFixed(1)}, ζ ${z.toFixed(3)}\n`);
    expect(heavy(0.7 * limit).sway).toBe(false);
    expect(heavy(1.4 * limit).sway).toBe(true);
  });
});

it("náhodná zadání: výpočet doběhne, píst zůstane ve zdvihu, objem i energie sedí", () => {
  let seed = 7;
  const rnd = (a: number, b: number) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(x: T, p: number): T | undefined => (rnd(0, 1) < p ? x : undefined);
  for (let i = 0; i < 40; i++) {
    const D = rnd(0.025, 0.2);
    const q = rnd(5, 120) / 60_000;
    const k = kOf(q, rnd(2, 20) * 1e5);
    const c: HydRam = {
      D, d: D * rnd(0.4, 0.7), stroke: rnd(0.05, 1), mass: rnd(0, 3000), angle: rnd(-90, 90), valve: { k, shift: rnd(0, 0.08) },
      load: pick({ f: rnd(0, 0.9) * 1e7 * D * D, pull: rnd(0, 1) > 0.5 }, 0.5), line: pick({ d: rnd(0.006, 0.025), l: rnd(0.5, 8), hose: rnd(0, 1) > 0.5 }, 0.6),
      throttle: pick({ out: k * rnd(0.1, 1), in: k * rnd(0.1, 1), meterIn: rnd(0, 1) > 0.7 }, 0.5), cushion: pick({ l: 0.02, out: k * rnd(0.02, 0.3), in: k * rnd(0.02, 0.3) }, 0.4), leak: pick(rnd(0, 1e-12), 0.5),
    };
    const s: Power = { p: rnd(40, 300) * 1e5, q, etaV: rnd(0.85, 1), etaM: rnd(0.85, 1), comp: rnd(0, 1) > 0.5, back: pick(rnd(0, 8) * 1e5, 0.3), acc: undefined };
    if (rnd(0, 1) > 0.6) s.acc = { V: rnd(0.5, 20) / 1000, p0: s.p * rnd(0.4, 0.9) };
    for (const way of ["out", "in"] as const) {
      const r = stroke(c, s, { ...OIL, air: rnd(0, 0.03) }, { way });
      const tag = `${i} ${way}`;
      expect(r.x >= -1e-9 && r.x <= c.stroke + 1e-9, tag).toBe(true);
      expect(Number.isFinite(r.peak) && r.dip > -1.02e5, tag).toBe(true);
      expect(r.leakOil, tag).toBeLessThan(1e-7);
      expect(r.leakEnergy, `${tag} energie`).toBeLessThan(0.01);
    }
  }
}, 240_000);
