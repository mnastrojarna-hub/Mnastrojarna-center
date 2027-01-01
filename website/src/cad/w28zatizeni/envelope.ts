/**
 * LT28-13 – obálka násobků: obraty a poryvy podle veřejných předpisů (jen vzorce a mezní hodnoty, text předpisu v programu není).
 *
 *   CS-25 (14 CFR Part 25): obraty čl. 25.337, obálka 25.333, poryv 1 − cos čl. 25.341(a), přistání 25.473, součinitel 1,5 čl. 25.303.
 *   CS-23 (14 CFR Part 23, znění do roku 2017): obraty 23.337, obálka a poryvy 23.333, násobek z poryvu 23.341, přistání 23.473.
 *
 * Násobek z poryvu se u obou počítá Prattovým vzorcem z čl. 23.341(c) (NACA Report 1206): tuhé letadlo, jen svislý pohyb. CS-25 chce
 * dynamický výpočet s pružným drakem, proto je tam poryv jen odhadem; síla poryvu se bere podle 25.341(a) bez zmírnění Fg (Fg = 1).
 * Rychlosti jsou ekvivalentní (EAS) v m/s, jednotky SI.
 */
import { isa } from "../w28drak/aero";

export const G = 9.80665;
export const RHO0 = 1.225;
const FT = 0.3048;
const LB = 0.45359237;
/** kg/m² → lb/ft² */
export const FT_LB = FT ** 2 / LB;
export type Rule = "25" | "23";
export type EnvIn = {
  rule: Rule; /** kg */ m: number; /** m² */ S: number; /** střední tětiva m */ c: number; /** sklon vztlaku letounu 1/rad */ a: number; /** m */ h: number;
  /** největší a nejmenší součinitel vztlaku celého letounu bez klapek */ clMax: number; clMin: number; VC: number; VD: number; /** zadané násobky místo předpisu */ nPos?: number; nNeg?: number;
};
export type Point = { id: string; kind: "man" | "gust"; /** EAS m/s */ V: number; n: number; /** článek */ art: string; /** rychlost poryvu m/s EAS */ U?: number; /** násobek omezený odtržením proudu */ stall?: boolean };
export type Envelope = EnvIn & { nMax: number; nMin: number; /** pádová rychlost při n = 1 */ VS: number; VA: number; Kg: number; mu: number; points: Point[] };

/** hmotnost, od které se bere CS-25 (strop kategorie commuter v CS-23: 19 000 lb) */
export const HEAVY = 19_000 * LB;

const line = (x: number, t: readonly [number, number][]): number => {
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return t[i - 1][1] + ((t[i][1] - t[i - 1][1]) * (x - t[i - 1][0])) / (t[i][0] - t[i - 1][0]);
  return t[t.length - 1][1];
};

/** kladný a záporný násobek obratu */
export function manoeuvre(rule: Rule, m: number): [number, number] {
  const n = Math.min(3.8, 2.1 + 24_000 / (m / LB + 10_000));
  return rule === "25" ? [Math.max(2.5, n), -1] : [n, -0.4 * n];
}
/** rychlost poryvu při VC [m/s EAS]; při VD je poloviční */
export function gustSpeed(rule: Rule, h: number, c: number): number {
  const ft = h / FT;
  if (rule === "23") return line(ft, [[20_000, 50], [50_000, 25]]) * FT;
  // vzdálenost k vrcholu 12,5 tětivy jako v Prattově vzorci, v mezích předpisu 30 až 350 stop
  const H = Math.min(350, Math.max(30, (12.5 * c) / FT));
  return line(ft, [[0, 56], [15_000, 44], [60_000, 20.86]]) * FT * (H / 350) ** (1 / 6);
}
/** zmírnění poryvu Kg a hmotnostní poměr μg */
export function alleviation(i: Pick<EnvIn, "m" | "S" | "c" | "a" | "h">): [number, number] {
  const mu = (2 * i.m) / (i.S * isa(i.h).rho * i.c * i.a);
  return [(0.88 * mu) / (5.3 + mu), mu];
}

export function envelope(i: EnvIn): Envelope {
  const [p, q] = manoeuvre(i.rule, i.m);
  const [nMax, nMin] = [i.nPos ?? p, i.nNeg ?? q];
  const W = i.m * G;
  const qS = (V: number) => 0.5 * RHO0 * V * V * i.S;
  const VS = Math.sqrt((2 * W) / (RHO0 * i.S * i.clMax));
  const VA = Math.min(i.VC, VS * Math.sqrt(nMax));
  const [Kg, mu] = alleviation(i);
  const U = gustSpeed(i.rule, i.h, i.c);
  const arts = i.rule === "25" ? { pos: "25.337(b)", neg: "25.337(c)", gust: "25.341(a)" } : { pos: "23.337(a)", neg: "23.337(b)", gust: "23.341" };
  const points: Point[] = [];
  const put = (x: Point) => {
    const [top, low] = [(qS(x.V) * i.clMax) / W, (qS(x.V) * i.clMin) / W];
    const n = Math.max(low, Math.min(top, x.n));
    points.push({ ...x, n, ...(Math.abs(n - x.n) > 1e-9 ? { stall: true } : {}) });
  };
  put({ id: "A", kind: "man", V: VA, n: nMax, art: arts.pos });
  put({ id: "C", kind: "man", V: i.VC, n: nMax, art: arts.pos });
  put({ id: "D", kind: "man", V: i.VD, n: nMax, art: arts.pos });
  put({ id: "F", kind: "man", V: i.VC, n: nMin, art: arts.neg });
  for (const [V, k, id] of [[i.VC, 1, "C"], [i.VD, 0.5, "D"]] as const) {
    const d = (Kg * RHO0 * U * k * V * i.a * i.S) / (2 * W);
    put({ id: `G${id}+`, kind: "gust", V, n: 1 + d, art: arts.gust, U: U * k });
    put({ id: `G${id}-`, kind: "gust", V, n: 1 - d, art: arts.gust, U: -U * k });
  }
  return { ...i, nMax, nMin, VS, VA, Kg, mu, points };
}

/** rychlost klesání při dosednutí [m/s] a podíl vztlaku křídla na tíze */
export function touchdown(rule: Rule, m: number, S: number, heavy: boolean): { v: number; lift: number; art: string } {
  if (rule === "25") return { v: (heavy ? 6 : 10) * FT, lift: 1, art: "25.473(a)" };
  const ws = m / LB / (S / FT ** 2);
  return { v: Math.min(10, Math.max(7, 4.4 * ws ** 0.25)) * FT, lift: 2 / 3, art: "23.473(d), (e)" };
}
/**
 * Největší síla podvozku při dosednutí z energie: ½·m·v² = η·F·s − (1 − L)·W·s; η = účinnost tlumiče s pneumatikou, s = stlačení.
 * Předpis 23: násobek setrvačnosti nejméně 2,67 a násobek od země nejméně 2 (23.473(g)).
 */
export function gearForce(m: number, v: number, stroke: number, eta: number, lift: number): number {
  return (0.5 * m * v * v) / (eta * stroke) + ((1 - lift) * m * G) / eta;
}
