/**
 * LT28-05: elektronika proti číslům, která nevyšla z tohoto programu: přesné řešení Shockleyho rovnice Lambertovou funkcí, uzavřené
 * vzorce, samostatná integrace psaná přímo v testu a číselné příklady z učebnice Sedra, Smith: Microelectronic Circuits, 5. vydání
 * (u příkladů je uvedené číslo; kniha počítá s Ube 0,7 V a teplotním napětím 25 mV).
 */
import { appendFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CIRCUIT_COMMANDS, parseCircuitLine } from "./parse";
import { schemeSvg, waveSvg } from "./picture";
import { solveCircuit, type Result } from "./solve";
import { circuitKv, circuitLines } from "./text";

const run = (text: string): Result => solveCircuit(parseCircuitLine(`obvod ${text}`)!.net);
const u = (r: Result, n: string) => r.nodes.find((x) => x.name === n)!.u;
const el = (r: Result, n: string) => r.els.find((x) => x.name === n)!;
const part = (r: Result, n: string) => r.parts.find((x) => x.name === n)!;
const logic = (r: Result, n: string) => r.logic.find((x) => x.name === n)!;
function close(what: string, got: number, want: number, tol = 1e-3, of = Math.abs(want)) {
  const d = Math.abs(got - want) / of;
  if (process.env.OBVOD_ODCHYLKY) appendFileSync(process.env.OBVOD_ODCHYLKY, `${what}\t${got}\t${want}\t${(100 * d).toExponential(2)} %\n`);
  expect(d, `${what}: ${got}, přesně ${want}`).toBeLessThan(tol);
}
/** hodnota průběhu uzlu v čase t (lineárně mezi uloženými body) */
function at(r: Result, node: string, t: number): number {
  const c = r.run!.q.at.get(node)!;
  const k = Math.max(1, r.run!.t.findIndex((x) => x >= t));
  const [a, b] = [r.run!.t[k - 1], r.run!.t[k]];
  return r.run!.x[k - 1][c] + ((r.run!.x[k][c] - r.run!.x[k - 1][c]) * (t - a)) / (b - a || 1);
}
const VT = (1.380649e-23 * 300.15) / 1.602176634e-19;
/** Lambertova funkce z logaritmu argumentu: w + ln w = l */
function lambert(l: number): number {
  if (l < -30) return Math.exp(l);
  let w = l > 1 ? l - Math.log(l) : Math.exp(l);
  for (let k = 0; k < 100; k++) w -= (w + Math.log(w) - l) / (1 + 1 / w);
  return w;
}
/** kořen rostoucí funkce půlením */
function root(f: (x: number) => number, a: number, b: number): number {
  for (let k = 0; k < 200; k++) {
    const m = (a + b) / 2;
    if (f(m) > 0) b = m;
    else a = m;
  }
  return (a + b) / 2;
}

describe("dioda", () => {
  it("dioda s odporem: I = nVt/R·W(Is·R/nVt·e^((U+Is·R)/nVt)) − Is", () => {
    for (const [U, R, Is, n] of [[5, 1000, 1e-14, 1], [12, 47, 2e-9, 1.8], [0.5, 1e4, 1e-12, 1], [100, 10, 1e-14, 1]]) {
      const nv = n * VT;
      const I = (nv / R) * lambert(Math.log((Is * R) / nv) + (U + Is * R) / nv) - Is;
      close(`dioda ${U} V ${R} Ω`, el(run(`U1 A 0 ${U} V; R1 A B ${R}; D1 B 0 Is ${Is} n ${n}`), "D1").i, I, 1e-6);
      // Rs diody se jen přičte k odporu
      close(`dioda ${U} V ${R} Ω s Rs`, el(run(`U1 A 0 ${U} V; R1 A B ${R * 0.75}; D1 B 0 Is ${Is} n ${n} Rs ${R * 0.25}`), "D1").i, I, 1e-6);
    }
    // závěrný směr: jen saturační proud
    close("závěrný proud", el(run("U1 A 0 −5 V; R1 A B 1k; D1 B 0 Is 1e-9".replace("−", "-")), "D1").i, -1e-9, 1e-3);
  });
  it("zadaný bod 2 V 20 mA u LED: předřadný odpor (12 − 2)/0,02 = 500 Ω dá 20 mA", () => {
    close("LED v zadaném bodě", el(run("U1 A 0 12 V; R1 A B 500; LED1 B 0 2 V 20 mA"), "LED1").i, 0.02, 1e-6);
    expect(run("U1 A 0 12 V; R1 A B 220; LED1 B 0 2 V 20 mA max 30 mA").checks.find((c) => c.id === "imax.LED1")).toMatchObject({ state: "bad" });
  });
  it("Zenerův stabilizátor: přesně Lambertovou funkcí a podle učebnicového činitele rz/(R + rz)", () => {
    const [Uz, Iz, rz, R] = [5.1, 5e-3, 10, 470];
    const w = Iz * rz;
    // U = I·R + Uz + w·ln(I/Iz)  →  I = w/R·W(Iz·R/w·e^((U−Uz)/w))
    const I = (U: number) => (w / R) * lambert(Math.log((Iz * R) / w) + (U - Uz) / w);
    const z = (U: number) => run(`U1 A 0 ${U} V; R1 A K 470; D1 0 K zener 5,1 V 5 mA Rz 10`);
    for (const U of [9, 12, 15]) close(`Zener ${U} V`, u(z(U), "K"), U - I(U) * R, 1e-6);
    // malá změna kolem bodu, kde teče právě Iz (dynamický odpor = rz)
    const U0 = Uz + Iz * R;
    close("Zener činitel stabilizace", (u(z(U0 + 0.01), "K") - u(z(U0 - 0.01), "K")) / 0.02, rz / (R + rz), 1e-3);
    expect(part(z(12), "D1").region).toBe("zener");
  });
  it("jednocestný usměrňovač s filtrem: proti samostatné integraci metodou RK4 s krokem 1 µs", () => {
    const [Is, Rs, C, RL, f, U] = [1e-12, 1, 1e-3, 100, 50, 12 * Math.SQRT2];
    const id = (v: number) => (v / Rs > 60 ? NaN : (VT / Rs) * lambert(Math.log((Is * Rs) / VT) + (v + Is * Rs) / VT) - Is);
    const dv = (t: number, v: number) => (id(U * Math.sin(2 * Math.PI * f * t) - v) - v / RL) / C;
    let v = 0;
    const h = 1e-6;
    const [want, mm] = [new Map<number, number>(), [Infinity, 0]];
    for (let k = 0; k < 100_000; k++) {
      const t = k * h;
      if (k % 5000 === 0) want.set(k, v);
      if (k >= 80_000) (mm[0] = Math.min(mm[0], v)), (mm[1] = Math.max(mm[1], v));
      const k1 = dv(t, v), k2 = dv(t + h / 2, v + (h / 2) * k1), k3 = dv(t + h / 2, v + (h / 2) * k2), k4 = dv(t + h, v + h * k3);
      v += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    }
    const r = run("U1 A 0 12 V 50 Hz; D1 A B Is 1e-12 Rs 1; C1 B 0 1 mF; R1 B 0 100; čas 100 ms");
    close("usměrňovač na konci", u(r, "B"), v, 1e-4);
    const n = r.nodes.find((x) => x.name === "B")!;
    close("usměrňovač největší napětí", n.max!, mm[1], 1e-4);
    close("usměrňovač nejmenší v poslední periodě", Math.min(...r.run!.t.flatMap((t, k) => (t >= 0.08 ? [r.run!.x[k][r.run!.q.at.get("B")!]] : []))), mm[0], 1e-3);
    expect(r.balance.err).toBeLessThan(1e-4);
  });
  it("můstkový usměrňovač: zvlnění do I/(2·f·C), nulová dioda sebere jiskru cívky", () => {
    const r = run("U1 A B 24 V 50 Hz Ri 0,1; D1 A P; D2 B P; D3 0 A; D4 0 B; C1 P 0 4,7 mF; R1 P 0 24; čas 200 ms; od ustáleného");
    const p = r.run!.t.flatMap((t, k) => (t > 0.18 ? [r.run!.x[k][r.run!.q.at.get("P")!]] : []));
    const ripple = Math.max(...p) - Math.min(...p);
    const bound = Math.max(...p) / 24 / (2 * 50 * 4.7e-3);
    expect(ripple).toBeLessThan(bound);
    expect(ripple).toBeGreaterThan(0.6 * bound);
    const s = run("U1 A 0 24 V; S1 A B rozepnout 10 ms; L1 B 0 100 mH R 24; D1 0 B; čas 30 ms; od ustáleného");
    expect(s.run!.spark).toBeUndefined();
    // proud dobíhá přes diodu: L·di/dt + R·i + Ud = 0, Ud mezi 0,5 a 0,85 V (0,7 V při 10 mA)
    const i = s.run!.x[s.run!.t.findIndex((t) => t >= 0.014)][s.run!.q.cur.get("L1")!];
    const tail = (Ud: number, t: number) => (1 + Ud / 24) * Math.exp(-t * 240) - Ud / 24;
    expect(i).toBeLessThan(tail(0.5, s.run!.t.find((t) => t >= 0.014)! - 0.01));
    expect(i).toBeGreaterThan(tail(0.85, s.run!.t.find((t) => t >= 0.014)! - 0.01));
  });
});

describe("tranzistory", () => {
  const Is = 1.28e-3 / Math.exp(0.7 / VT);
  it("Sedra–Smith příklad 5.10: dělič 100k/50k, RC 5k, RE 3k, β 100, 15 V → UB 4,57 V, IC 1,28 mA, UC 8,6 V", () => {
    const r = run(`U1 P 0 15 V; R1 P B 100k; R2 B 0 50k; R3 P C 5k; R4 E 0 3k; Q1 C B E npn beta 100 Is ${Is}`);
    close("5.10 UB", u(r, "B"), 4.57, 2e-3);
    close("5.10 IC", el(r, "Q1").i, 1.28e-3, 5e-3);
    close("5.10 UC", u(r, "C"), 8.6, 2e-3);
    expect(part(r, "Q1").region).toBe("active");
    // přesně: (Uth − Ube − (β+1)·IB·RE)/Rth = IB, Ube z Shockleyho rovnice
    const ib = root((x) => x * (100e3 / 3) + VT * Math.log((x * 100) / Is + 1) + 101 * x * 3000 - 5, 1e-9, 1e-3);
    close("5.10 přesně IC", el(r, "Q1").i, 100 * ib, 1e-6);
  });
  it("Sedra–Smith příklad 4.2 a 4.5: MOSFET 0,4 mA / 0,5 V a 0,5 mA / UD 7 V, US 3 V", () => {
    const a = run("U1 P 0 2,5 V; U2 N 0 -2,5 V; R1 P D 5k; R2 S N 3,25k; M1 D 0 S nmos Uth 0,7 V K 3,2 mA/V2");
    close("4.2 ID", el(a, "M1").i, 0.4e-3, 1e-6);
    close("4.2 UD", u(a, "D"), 0.5, 1e-6);
    const b = run("U1 P 0 10 V; R1 P G 10M; R2 G 0 10M; R3 P D 6k; R4 S 0 6k; M1 D G S nmos Uth 1 V K 1 mA/V2");
    close("4.5 ID", el(b, "M1").i, 0.5e-3, 1e-6);
    close("4.5 UD", u(b, "D"), 7, 1e-6);
    close("4.5 US", u(b, "S"), 3, 1e-6);
  });
  it("PNP a PMOS jsou zrcadlem NPN a NMOS", () => {
    const n = run("U1 P 0 10 V; R1 P B 470k; R2 P C 2k; Q1 C B 0 npn beta 150 Ua 80 V");
    const p = run("U1 P 0 -10 V; R1 P B 470k; R2 P C 2k; Q1 C B 0 pnp beta 150 Ua 80 V");
    close("PNP", u(p, "C"), -u(n, "C"), 1e-9);
    const m = run("U1 P 0 10 V; R1 P G 1M; R2 G 0 1M; R3 P D 1k; M1 D G 0 nmos Uth 2 V K 1 mA/V2 lambda 0,02");
    const q = run("U1 P 0 -10 V; R1 P G 1M; R2 G 0 1M; R3 P D 1k; M1 D G 0 pmos Uth 2 V K 1 mA/V2 lambda 0,02");
    close("PMOS", u(q, "D"), -u(m, "D"), 1e-9);
  });
  it("proudové zrcadlo 1/(1 + 2/β) a diferenciální stupeň α·I·tanh(Ud/2Vt)", () => {
    const r = run("U1 P 0 10 V; R1 P A 10k; Q1 A A 0 npn beta 50; Q2 B A 0 npn beta 50; U2 B 0 5 V");
    close("zrcadlo", el(r, "Q2").i / el(r, "R1").i, 1 / (1 + 2 / 50), 1e-6);
    for (const d of [0.01, 0.05, -0.1]) {
      const s = run(`U1 P 0 10 V; R1 P C 1k; R2 P D 1k; U2 X 0 ${d} V; Q1 C X E npn beta 100; Q2 D 0 E npn beta 100; I1 0 E 2 mA`.replace("I1 0 E", "I1 0 E"));
      close(`diferenciální stupeň ${d} V`, el(s, "Q1").i - el(s, "Q2").i, (100 / 101) * 2e-3 * Math.tanh(d / (2 * VT)), 1e-6);
    }
  });
  it("sepnutý tranzistor: Uce sat z Ebersova–Mollova modelu, UC = Vt·ln((1/αR + βf/βr)/(1 − βf/βF))", () => {
    const r = run("U1 P 0 12 V; R1 P B 10k; R2 P C 1k; Q1 C B 0 npn beta 200 betaR 2");
    const q = el(r, "Q1").i;
    const ib = part(r, "Q1").ib!;
    const forced = q / ib;
    close("Uce sat", u(r, "C"), VT * Math.log((1 + (1 + forced) / 2) / (1 - forced / 200)), 1e-6);
    expect(part(r, "Q1").region).toBe("sat");
  });
  it("vybití kondenzátoru MOSFETem: saturace I·t/C, pak v/(2Uo − v) klesá s e^(−k·Uo·t/C)", () => {
    const [k, Uo, C, U0] = [2e-3, 3, 1e-6, 10];
    const t1 = (C * (U0 - Uo)) / (0.5 * k * Uo * Uo);
    const v = (t: number) => (t < t1 ? U0 - (0.5 * k * Uo * Uo * t) / C : (2 * Uo) / (1 + Math.exp((k * Uo * (t - t1)) / C)));
    const r = run("U1 G 0 5 V; C1 D 0 1 uF počátek 10 V; M1 D G 0 nmos Uth 2 V K 2 mA/V2; R1 D 0 1G; čas 1,5 ms");
    for (const t of [0.3e-3, 0.9e-3, 1.5e-3]) close(`MOSFET vybíjení ${t * 1e3} ms`, at(r, "D", t), v(t), 1e-3, U0);
    close("MOSFET teplo", r.run!.energy.get("M1")!, 0.5 * C * (U0 ** 2 - v(1.5e-3) ** 2), 1e-3);
  });
});

describe("obvod, který se překlápí skokem", () => {
  it("astabilní klopný obvod ze dvou tranzistorů: T = 2·R·C·ln((2U − Ube − Uces)/(U − Ube))", () => {
    const r = run("U1 P 0 12 V; R1 P C1 1k; R2 P C2 1k; R3 P B1 47k; R4 P B2 47k; C1 C1 B2 100 nF počátek 1 V; C2 C2 B1 100 nF; Q1 C1 B1 0 npn; Q2 C2 B2 0 npn; čas 40 ms");
    const c = r.run!.q.at.get("C1")!;
    const ups: number[] = [];
    for (let k = 1; k < r.run!.t.length; k++) if (r.run!.x[k - 1][c] < 6 && r.run!.x[k][c] >= 6) ups.push(r.run!.t[k]);
    // napětí sepnutého tranzistoru z Ebersova–Mollova modelu: Ube 0,72 V těsně před překlopením a 0,6 V na začátku vedení
    close("astabilní obvod perioda", (ups[ups.length - 1] - ups[1]) / (ups.length - 2), 2 * 47e3 * 1e-7 * Math.log((24 - 0.72 - 0.12) / (12 - 0.6)), 0.02);
    expect(r.notes.join()).toMatch(/kapacita spojů/);
    expect(Math.abs(el(r, "C1").max!)).toBeLessThan(5);
    expect(r.balance.err).toBeLessThan(1e-4);
  });
});

describe("malý signál", () => {
  it("Sedra–Smith příklad 5.14: zesílení −3,04 (s Vt 25 mV); přesně s Vt při 27 °C", () => {
    const Is = 2.3e-3 / Math.exp(0.7 / VT);
    const r = run(`U1 P 0 10 V; U2 X 0 1 mV 1 kHz posun 3 V; R1 X B 100k; R2 P C 3k; Q1 C B 0 npn beta 100 Is ${Is}`);
    const ic = part(r, "Q1").i;
    close("5.14 IC", ic, 2.3e-3, 2e-3);
    const [gm, rpi] = [ic / VT, (100 * VT) / ic];
    const gain = u(r, "C") / 1e-3;
    close("5.14 přesně", gain, (gm * 3000 * rpi) / (rpi + 1e5), 1e-5);
    close("5.14 kniha", gain, 3.04, 0.03);
    close("5.14 otočení fáze", Math.abs(r.nodes.find((n) => n.name === "C")!.ph!), 180, 1e-6);
  });
  it("zesilovač se společným emitorem a vazebními kondenzátory: zesílení, dolní a horní mez proti ručním fázorům", () => {
    const text = "U1 P 0 12 V; U2 X 0 1 mV 1 kHz; R5 X S 600; C1 S B 1 uF; R1 P B 82k; R2 B 0 18k; R3 P C 4,7k; R4 E 0 1k; C2 E 0 100 uF; Q1 C B E npn beta 200 Ua 100 V Cbc 5 pF Cbe 20 pF";
    const r = run(`${text}; frekvence 1 Hz 100 MHz výstup C`);
    const q = part(r, "Q1");
    const [ic, ib] = [q.i, q.ib!];
    const bc = u(r, "B") - u(r, "C");
    // náhradní schéma pí z proudů pracovního bodu: gm, rpi, ro (Early)
    const k = 1 - bc / 100;
    const [gm, gp, go] = [ic / VT, ib / VT, ic / k / 100];
    type Z = [number, number];
    const mul = (a: Z, b: Z): Z => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
    const div = (a: Z, b: Z): Z => mul(a, [b[0] / (b[0] ** 2 + b[1] ** 2), -b[1] / (b[0] ** 2 + b[1] ** 2)]);
    const sub = (a: Z, b: Z): Z => [a[0] - b[0], a[1] - b[1]];
    const gain = (f: number): number => {
      const w = 2 * Math.PI * f;
      // tři uzlové rovnice B, C, E řešené Cramerovým pravidlem
      const ys: Z = div([1, 0], [600, -1 / (w * 1e-6)]);
      const gpi: Z = [gp, w * 20e-12];
      const ymu: Z = [0, w * 5e-12];
      const ye: Z = [1 / 1000, w * 100e-6];
      // Early: d ic = gm·ube − go·ubc
      const M: Z[][] = [
        [[ys[0] + gpi[0] + ymu[0] + 1 / 82e3 + 1 / 18e3, ys[1] + gpi[1] + ymu[1]], [-ymu[0], -ymu[1]], [-gpi[0], -gpi[1]]],
        [[gm - go - ymu[0], -ymu[1]], [go + 1 / 4700 + ymu[0], ymu[1]], [-gm, 0]],
        [[-gpi[0] - gm + go, -gpi[1]], [-go, 0], [gpi[0] + gm + ye[0], gpi[1] + ye[1]]],
      ];
      const det = (m: Z[][]): Z => {
        const t = (a: Z, b: Z, c: Z) => mul(mul(a, b), c);
        const p = [t(m[0][0], m[1][1], m[2][2]), t(m[0][1], m[1][2], m[2][0]), t(m[0][2], m[1][0], m[2][1])];
        const n = [t(m[0][2], m[1][1], m[2][0]), t(m[0][0], m[1][2], m[2][1]), t(m[0][1], m[1][0], m[2][2])];
        return sub(p.reduce<Z>((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]), n.reduce<Z>((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]));
      };
      const N = M.map((row, i) => row.map((c, j): Z => (j === 1 ? (i === 0 ? ys : [0, 0]) : c)));
      const g = div(det(N), det(M));
      return Math.hypot(...g);
    };
    const b = r.bode!;
    close("SE zesílení", b.top.mag, gain(b.top.f), 1e-3);
    close("SE dolní mez", gain(b.low!), b.top.mag / Math.SQRT2, 1e-3);
    close("SE horní mez", gain(b.high!), b.top.mag / Math.SQRT2, 1e-3);
    expect(b.top.mag).toBeGreaterThan(100);
    const one = run(text);
    close("SE při 1 kHz", u(one, "C") / 1e-3, gain(1000), 1e-3);
  });
  it("emitorový sledovač: (β+1)·RE/((β+1)·RE + rπ + RS)", () => {
    const r = run("U1 P 0 12 V; U2 X 0 1 mV 1 kHz posun 6 V; R1 X B 10k; R2 E 0 1k; Q1 P B E npn beta 100");
    const rpi = VT / part(r, "Q1").ib!;
    close("sledovač", u(r, "E") / 1e-3, (101 * 1000) / (101 * 1000 + rpi + 10_000), 1e-5);
  });
  it("RC článek: −3 dB při 1/(2πRC), fáze −45°; stejnosměrný a střídavý zdroj najednou se sečtou", () => {
    const r = run("U1 A 0 1 V; R1 A B 1k; C1 B 0 100 nF; frekvence 0,1 Hz 1 MHz výstup B vstup U1");
    close("RC mezní kmitočet", r.bode!.high!, 1 / (2 * Math.PI * 1e3 * 1e-7), 1e-6);
    const s = run("U1 A 0 10 V; U2 B 0 5 V 50 Hz; R1 A C 100; R2 B C 100; R3 C 0 100");
    const c = s.nodes.find((n) => n.name === "C")!;
    close("DC složka", c.dc!, 10 / 3, 1e-9);
    close("AC složka", c.u, 5 / 3, 1e-9);
    close("výkon obou složek", el(s, "R3").p, ((10 / 3) ** 2 + (5 / 3) ** 2) / 100, 1e-9);
    close("bilance", s.balance.source, s.balance.load, 1e-9);
  });
  it("velký signál na polovodiči se odmítne, hraniční je orientační", () => {
    expect(() => run("U1 A 0 12 V 50 Hz; D1 A B; R1 B 0 1k")).toThrow(/velký.*čas/);
    const t = "U1 P 0 10 V; R1 X B 100; R2 P C 1k; Q1 C B 0 npn beta 100; U2 X 0";
    expect(run(`${t} 1 mV 1 kHz posun 0,65 V`).doubts).toEqual([]);
    expect(run(`${t} 12 mV 1 kHz posun 0,65 V`).doubts.join()).toMatch(/už není malý/);
    expect(() => run(`${t} 1 V 1 kHz posun 0,65 V`)).toThrow(/velký/);
  });
});

describe("zesilovače", () => {
  it("invertující zesilovač s konečným ziskem −(R2/R1)/(1 + (1 + R2/R1)/A), na mezi výstupu drží", () => {
    for (const A of [1e5, 100]) close(`invertující A ${A}`, u(run(`U1 X 0 0,5 V; R1 X M 1k; R2 M Y 10k; OZ1 0 M Y zisk ${A} mez 12 V`), "Y"), (-10 * 0.5) / (1 + 11 / A), 1e-6);
    const r = run("U1 X 0 3 V; R1 X M 1k; R2 M Y 10k; OZ1 0 M Y mez 12 V");
    close("nasycený výstup", u(r, "Y"), -12, 1e-4);
    expect(r.checks.find((c) => c.id === "part.OZ1")).toMatchObject({ state: "warn" });
  });
  it("šířka pásma: f = GBW/(1 + R2/R1) + GBW/A, mezní kmitočet sledovače GBW", () => {
    const r = run("U1 X 0 0 V; R1 X M 1k; R2 M Y 10k; OZ1 0 M Y zisk 1e5 GBW 1 MHz; frekvence 100 Hz 10 MHz výstup Y");
    close("pásmo invertujícího", r.bode!.high!, 1e6 / 11 + 1e6 / 1e5, 1e-4);
  });
  it("odezva sledovače: malý skok 1 − e^(−2π·GBW·t), velký skok roste rychlostí přeběhu", () => {
    const a = run("U1 X 0 skok 1 mV; OZ1 X Y Y GBW 1 MHz zisk 1e6 přeběh 0,5 V/us; R1 Y 0 1k; čas 1 us");
    for (const t of [1e-7, 3e-7]) close(`malý skok ${t * 1e6} µs`, at(a, "Y", t), 1e-3 * (1 - Math.exp(-2 * Math.PI * 1e6 * t)), 2e-3);
    const b = run("U1 X 0 skok 10 V; OZ1 X Y Y GBW 1 MHz zisk 1e6 přeběh 0,5 V/us; R1 Y 0 1k; čas 30 us");
    close("rychlost přeběhu", (at(b, "Y", 12e-6) - at(b, "Y", 4e-6)) / 8e-6, 5e5, 1e-3);
  });
  it("integrátor: −A·U·(1 − e^(−t/((A+1)RC)))", () => {
    const r = run("U1 X 0 1 V; R1 X M 10k; C1 M Y 100 nF; OZ1 0 M Y zisk 1000 mez 12 V GBW 1 GHz přeběh 1000 V/us; čas 5 ms");
    close("integrátor", u(r, "Y"), -1000 * (1 - Math.exp(-5e-3 / (1001 * 1e-3))), 1e-3);
  });
  it("překlápěcí generátor s komparátorem: T = 2RC·ln(1 + 2·R1/R2)", () => {
    const r = run("KOMP1 P M Y mez -12 12 V; R1 P 0 10k; R2 Y P 10k; R3 Y M 10k; C1 M 0 100 nF; U1 Z 0 1 V; R4 Z P 1M; čas 12 ms");
    // R4 práh nepatrně posune: čtyři průchody počítané přesně z úrovní
    const [g1, g2, g4] = [1e-4, 1e-4, 1e-6];
    const th = (y: number) => (y * g2 + g4) / (g1 + g2 + g4);
    const [H, L] = [th(12), th(-12)];
    const T = 1e-3 * (Math.log((12 - L) / (12 - H)) + Math.log((-12 - H) / (-12 - L)));
    const c = r.run!.q.at.get("Y")!;
    const ups: number[] = [];
    for (let k = 1; k < r.run!.t.length; k++) if (r.run!.x[k - 1][c] < 0 && r.run!.x[k][c] >= 0) ups.push(r.run!.t[k]);
    close("perioda generátoru", (ups[ups.length - 1] - ups[1]) / (ups.length - 2), T, 1e-3);
  });
  it("kladná vazba: v ustáleném stavu odmítne (vrátka i generátor), nikdy číslo z nestabilního bodu", () => {
    expect(() => run("U1 X 0 0 V; R1 X P 1k; R2 P Y 10k; OZ1 P 0 Y mez 12 V")).toThrow(/stabilní.*čas/);
    expect(() => run("U1 P 0 5 V; R1 P C 1k; R2 P D 1k; R3 D B 10k; R4 C A 10k; Q1 C B 0 npn; Q2 D A 0 npn")).toThrow(/stabilní/);
  });
});

describe("číslicová část", () => {
  it("pravdivostní tabulky hradel", () => {
    const table: Record<string, string> = { and: "0001", or: "0111", nand: "1110", nor: "1000", xor: "0110", xnor: "1001" };
    for (const [g, want] of Object.entries(table)) {
      const got = [0, 1, 2, 3].map((k) => logic(run(`U1 A 0 ${k & 2 ? 5 : 0} V; U2 B 0 ${k & 1 ? 5 : 0} V; H1 A B Y ${g}; R1 Y 0 10k`), "H1").outs[0]).join("");
      expect(got, g).toBe(want);
    }
    expect([0, 5].map((v) => logic(run(`U1 A 0 ${v} V; H1 A Y not`), "H1").outs[0])).toEqual([1, 0]);
    // úplná sčítačka z pěti hradel: 1 + 1 + 1 = 11
    const s = run("U1 A 0 5 V; H1 A A X xor; H2 X A S xor; H3 A A C and; H4 X A D and; H5 C D P or");
    expect([logic(s, "H5").outs[0], logic(s, "H2").outs[0]]).toEqual([1, 1]);
  });
  it("klopné obvody: D a T na náběžnou hranu, JK překlápí, RS drží", () => {
    const clk = "U1 H 0 5 V; U2 C 0 obdélník 5 V 1 kHz střída 50";
    // náběžné hrany v 1, 2, 3, 4 ms (první náběh v 0 je výchozí stav)
    for (const [ms, q] of [[0.9, 0], [1.1, 1], [2.1, 0], [3.1, 1], [4.1, 0]]) {
      const r = run(`${clk}; KO1 H C Q QN tko; KO2 H H C J JN jkko; KO3 QD C D QD dko; čas ${ms} ms`.replace("KO3 QD C D QD dko", "KO3 DN C D DN dko"));
      expect([logic(r, "KO1").outs, logic(r, "KO2").outs, logic(r, "KO3").outs], `${ms} ms`).toEqual([[q, 1 - q], [q, 1 - q], [q, 1 - q]]);
    }
    const rs = run("U1 S 0 obdélník 5 V 100 Hz střída 10; U2 R 0 0 V; KO1 S R Q QN rsko; čas 9 ms");
    expect(logic(rs, "KO1").outs).toEqual([1, 0]);
  });
  it("čítač modulo 10 po 13 hranách ukáže 3, časovače TON, TOF, TP", () => {
    const r = run("U1 C 0 obdélník 5 V 1 kHz; U2 R 0 0 V; CT1 C R Q0 Q1 Q2 Q3 čítač modulo 10; čas 13,5 ms");
    expect(logic(r, "CT1")).toMatchObject({ n: 3, outs: [1, 1, 0, 0] });
    const t = run("U1 X 0 skok 5 V v 2 ms; CS1 X A ton 3 ms; CS2 X B tp 3 ms; R1 A 0 10k; R2 B 0 10k; čas 10 ms");
    const edge = (n: string, up: boolean) => t.run!.t[t.run!.x.findIndex((x, k) => k > 0 && (up ? x[t.run!.q.at.get(n)!] > 2.5 : x[t.run!.q.at.get(n)!] < 2.5 && t.run!.x[k - 1][t.run!.q.at.get(n)!] > 2.5))];
    close("TON", edge("A", true), 5e-3, 1e-4);
    close("TP začátek", edge("B", true), 2e-3, 1e-4);
    close("TP konec", edge("B", false), 5e-3, 1e-4);
  });
  it("převodníky: kód AD = celá část U/Uref·2^n, DA zpět s chybou do jednoho kroku", () => {
    const r = run("U1 X 0 3,3 V; AD1 X D0 D1 D2 D3 D4 D5 D6 D7 ad 5 V vzorek 1 ms; DA1 D0 D1 D2 D3 D4 D5 D6 D7 Y da 5 V; R1 Y 0 10k; čas 3 ms");
    expect(logic(r, "AD1").n).toBe(Math.floor((3.3 / 5) * 256));
    close("DA výstup", u(r, "Y"), (168 / 256) * 5, 1e-9);
  });
  it("kruhový generátor z lichého počtu hradel v ustáleném stavu odmítne", () => {
    expect(() => run("U1 X 0 5 V; H1 A B not; H2 B C not; H3 C A not; R1 X A 1M")).toThrow(/kmitá/);
  });
});

describe("regulátor a program", () => {
  const a = Math.exp(-1e-3 / 10e-3); // soustava RC 10 ms, vzorek 1 ms, výstup mezi vzorky drží
  it("regulátor P na článku RC: y_k = y∞ + (y0 − y∞)·(a − (1−a)·Kp)^k", () => {
    const r = run("PID1 Y X pid žádaná 3 V Kp 2 mez -100 100 V vzorek 1 ms; R1 X Y 10k; C1 Y 0 1 uF; čas 20,0001 ms");
    const [inf, q] = [(3 * 2) / 3, a - (1 - a) * 2];
    for (const k of [1, 3, 10, 20]) close(`P vzorek ${k}`, at(r, "Y", k * 1e-3), inf * (1 - q ** k), 1e-4, inf);
  });
  it("regulátor PI: kořeny charakteristické rovnice z² − (1 + a − b(Kp + Ki))·z + a − b·Kp = 0", () => {
    // integrál obdélníkem včetně současného vzorku: u = Kp·e + S, S += Ki·e, Ki = Kp·Ts/Ti
    const [Kp, Ki, b] = [2, (2 * 1e-3) / 10e-3, 1 - a];
    const [B, C] = [1 + a - b * (Kp + Ki), a - b * Kp];
    const D = Math.sqrt(B * B - 4 * C);
    const [z1, z2] = [(B + D) / 2, (B - D) / 2];
    // y0 = 0, y1 = b·(Kp + Ki)·w; y = w + c1·z1^k + c2·z2^k
    const w = 3;
    const y1 = b * (Kp + Ki) * w;
    const c1 = (y1 - w + w * z2) / (z1 - z2);
    const c2 = -w - c1;
    const r = run("PID1 Y X pid žádaná 3 V Kp 2 Ti 10 ms mez -100 100 V vzorek 1 ms; R1 X Y 10k; C1 Y 0 1 uF; čas 60,0001 ms");
    for (const k of [1, 5, 20, 60]) close(`PI vzorek ${k}`, at(r, "Y", k * 1e-3), w + c1 * z1 ** k + c2 * z2 ** k, 1e-4, w);
  });
  it("program se stavy: dvoupolohová regulace přepíná ve vypočtených časech", () => {
    const r = run("Y1 X výstup 24 V; R1 X T 10k; C1 T 0 1 uF; program 0,1 ms; stav TOPI Y1=24; stav CEKA Y1=0; přechod TOPI CEKA když U(T) > 12; přechod CEKA TOPI když U(T) < 8 a t > 1 ms; čas 30 ms");
    // nabití na 12 V: RC·ln 2 = 6,931 ms → vzorek 7,0 ms; pak pokles na 8 V
    const s = r.states!;
    expect(s[0]).toEqual([0, "TOPI"]);
    close("první vypnutí", s[1][0], 7.0e-3, 1e-6);
    const u1 = 24 * (1 - Math.exp(-0.7));
    close("druhé zapnutí", s[2][0], Math.ceil((7e-3 + 10e-3 * Math.log(u1 / 8)) * 1e4) / 1e4, 1e-6);
    const d = run("U1 X 0 3 V; AD1 X ad 10 bit 5 V; Y1 O výstup 5 V; stav A Y1=0; stav B Y1=5; přechod A B když AD1 >= 614 a t >= 2 ms; čas 5 ms");
    expect(d.states!.map((x) => x[1])).toEqual(["A", "B"]);
  });
});

describe("snímače", () => {
  it("platinový teploměr podle tabulky IEC 60751, NTC, 4–20 mA, tenzometrický můstek, enkodér", () => {
    for (const [t, r] of [[-100, 60.26], [0, 100], [100, 138.51], [400, 247.09], [850, 390.48]]) close(`Pt100 ${t} °C`, u(run(`I1 A 0 1 mA; B1 A 0 pt100 ${t} °C`), "A") * 1e3, r, 1e-4);
    close("NTC 80 °C", u(run("I1 A 0 0,1 mA; B1 A 0 ntc 10k 3950 80 °C"), "A") * 1e4, 10e3 * Math.exp(3950 * (1 / 353.15 - 1 / 298.15)), 1e-9);
    close("4–20 mA na 250 Ω", u(run("U1 P 0 24 V; B1 P A 4-20mA rozsah 0 10 bar hodnota 2,5 bar; R1 A 0 250"), "A"), 2, 1e-9);
    const m = run("U1 P 0 10 V; B1 P 0 A B tenzo 350 2 mV/V 50 %");
    close("tenzometrický můstek", u(m, "A") - u(m, "B"), 10 * 1e-3, 1e-9);
    const e = run("B1 A B enkodér 100 600 ot/min; U1 R 0 0 V; CT1 A R Q0 Q1 Q2 Q3 čítač; R1 B 0 1k; čas 10,5 ms");
    // 100 impulzů × 10 ot/s = 1 kHz
    expect(logic(e, "CT1").n).toBe(10);
  });
});

describe("chybné zadání elektroniky", () => {
  it.each([
    ["U1 A 0 5 V; M1 D G 0 nmos Uth 2 V K 0,1; R1 A D 1k", /G.*vstup prvku M1|vstup prvku M1/],
    ["U1 A 0 5 V; M1 A A 0 nmos K 0,1", /Uth/],
    ["U1 A 0 5 V; Q1 A B npn", /čekám 3 uzly/],
    ["U1 A 0 5 V; H1 A nand", /počet uzlů 1 nesedí/],
    ["U1 A 0 5 V; D1 A 0 zener", /Zenerovo napětí/],
    ["Y1 A výstup 5 V; R1 A 0 1k", /nemá program/],
    ["Y1 A výstup 5 V; R1 A 0 1k; stav A Y2=1; čas 1 ms", /výstup Y2/],
    ["Y1 A výstup 5 V; R1 A 0 1k; stav A Y1=1; přechod A B když A > 1; čas 1 ms", /stav B není/],
    ["U1 A 0 5 V; PID1 A B pid Kp 2; R1 B 0 1k; čas 1 ms", /žádaná/],
    ["U1 A 0 5 V; B1 A 0 pt100 2000 °C", /neplatnou/],
    ["U1 A 0 5 V; TY1 A 0 B", /tyristory/],
    ["U1 A 0 5 V; R1 A 0 1k; frekvence 1 kHz", /dva kmitočty/],
    ["U1 A 0 5 V; AD1 A ad 5 V", /pracuje v čase/],
  ])("%s", (text, want) => {
    expect(() => run(text)).toThrow(want);
  });
});

describe("výpis a obrázky elektroniky", () => {
  it("příkazy elektroniky z nápovědy jdou spočítat v každém jazyce", () => {
    for (const c of CIRCUIT_COMMANDS.slice(3)) {
      const got = [c.cmd, c.en, c.de].map((t) => solveCircuit(parseCircuitLine(t.replace(/[[\]]/g, ""))!.net));
      for (const g of got) expect(g.nodes.map((n) => n.u), c.cmd).toEqual(got[0].nodes.map((n) => n.u));
    }
  });
  it("schéma kreslí každou součástku, v úzkém okně se zalomí; Bodeho graf; strojový řádek", () => {
    const net = parseCircuitLine("obvod U1 P 0 12 V; U2 X 0 1 mV 1 kHz posun 3 V; R1 X B 100k; R2 P C 3k; Q1 C B 0 npn beta 100; D1 0 C zener 15 V; OZ1 C M M; R3 M 0 1k; M1 P M S nmos Uth 2 V K 0,1; R4 S 0 1k; frekvence 10 Hz 1 MHz výstup S")!.net;
    const wide = schemeSvg(net);
    const slim = schemeSvg(net, { width: 340 });
    const size = (s: string) => /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(s)!.slice(1).map(Number);
    expect(size(slim)[0]).toBeLessThanOrEqual(340);
    expect(size(slim)[1]).toBeGreaterThan(size(wide)[1]);
    for (const n of ["Q1", "D1", "OZ1", "M1", "NPN", "NMOS"]) expect(wide).toContain(`>${n}<`);
    const r = solveCircuit(net);
    expect(waveSvg(r)).toMatch(/kmitočet.*zesílení \[dB\].*fáze/);
    expect(circuitKv(r)).toMatch(/part=Q1:active,D1:off,OZ1:active,M1:active .*gain=2\.8/);
    expect(circuitLines(r, net).join("\n")).toMatch(/Přenos U2 → S/);
  });
  it("transformátor má ve schématu jádro", () => {
    expect(schemeSvg(parseCircuitLine("obvod U1 A 0 230 V 50 Hz; T1 A 0 B 0 230/24; R1 B 0 10")!.net)).toMatch(/M([\d.]+) ([\d.]+)V([\d.]+)M[\d.]+ \2V\3/);
  });
});
