/**
 * Vlna 28, LT28-04 – trojfázový asynchronní motor ze štítku: náhradní obvod Γ (příčná větev přímo na svorkách, rotor R/s + jX).
 * Ve jmenovitém bodě dá přesně štítek (proud, účiník, otáčky, výkon); mezi ním a bodem zvratu platí Klossův vztah.
 */
import type { El } from "./net";

export type Cx = [number, number];
export type Induction = {
  /** synchronní úhlová rychlost [rad/s], pólpáry, jmenovitý skluz, skluz zvratu */
  ws: number; pp: number; sn: number; sk: number;
  Mn: number; over: number;
  /** příčná větev na fázi [S], odpor a reaktance rotoru na fázi [Ω] */
  G0: number; B0: number; R2: number; X: number;
  /** štítek není s náhradním obvodem v souladu (účiník, účinnost) */
  odd?: "power" | "cos";
};
export const OVERLOAD = 2.5;

export function induction(e: Extract<El, { k: "A" }>, f: number): Induction {
  const pp = Math.floor((2 * Math.PI * f) / e.w + 1e-9);
  const ws = (2 * Math.PI * f) / Math.max(1, pp);
  const sn = 1 - e.w / ws;
  const U = e.u / Math.sqrt(3);
  const S = Math.sqrt(3) * e.u * e.i;
  const Pgap = e.p / (1 - sn);
  const Mn = e.p / e.w;
  const P1 = S * e.cos;
  const Q1 = S * Math.sqrt(1 - e.cos ** 2);
  let over = e.over ?? OVERLOAD;
  const calc = (m: number) => {
    const sk = sn * (m + Math.sqrt(m * m - 1));
    const X = (3 * U * U) / (2 * m * Pgap);
    const R2 = sk * X;
    const I2 = (U * U) / ((R2 / sn) ** 2 + X * X);
    return { sk, X, R2, Q2: 3 * I2 * X };
  };
  let c = calc(over);
  // bez zadané přetížitelnosti se zvolí taková, aby štítkový účiník vyšel
  if (e.over === undefined) for (; c.Q2 > Q1 && over < 6; c = calc(over)) over += 0.1;
  const odd = P1 < Pgap * 0.999 ? "power" : c.Q2 > Q1 * 1.001 ? "cos" : undefined;
  return { ws, pp, sn, sk: c.sk, Mn, over, G0: Math.max(0, P1 - Pgap) / (3 * U * U), B0: Math.max(0, Q1 - c.Q2) / (3 * U * U), R2: c.R2, X: c.X, ...(odd ? { odd } : {}) };
}
/** admitance na fázi při skluzu s */
export function admittance(m: Induction, s: number): Cx {
  if (Math.abs(s) < 1e-12) return [m.G0, -m.B0];
  const r = m.R2 / s;
  const d = r * r + m.X * m.X;
  return [m.G0 + r / d, -m.B0 - m.X / d];
}
/** moment ve vzduchové mezeře [N·m] při fázovém napětí U a skluzu s */
export const torque = (m: Induction, U: number, s: number): number => (Math.abs(s) < 1e-12 ? 0 : (3 * U * U * (m.R2 / s)) / ((m.R2 / s) ** 2 + m.X ** 2) / m.ws);
/** pracovní skluz: moment sousledné minus zpětné složky = zátěž; null = motor ji neutáhne */
export function slipFor(m: Induction, U1: number, U2: number, load: number): number | null {
  const T = (s: number) => torque(m, U1, s) - torque(m, U2, 2 - s) - load;
  const top = Math.min(1, m.sk * 1.2);
  let lo = -m.sk;
  if (T(lo) > 0) return null;
  for (let k = 1; k <= 200; k++) {
    let hi = -m.sk + ((top + m.sk) * k) / 200;
    if (T(hi) < 0) {
      lo = hi;
      continue;
    }
    for (let i = 0; i < 80; i++) {
      const c = (lo + hi) / 2;
      if (T(c) < 0) lo = c;
      else hi = c;
    }
    return (lo + hi) / 2;
  }
  return null;
}
/** náběhový (záběrný) stav: admitance při stojícím rotoru podle poměru Ik/In, účiník kolem 0,3 */
export const startAdmittance = (e: Extract<El, { k: "A" }>, ratio: number): Cx => {
  const y = (ratio * e.i) / (e.u / Math.sqrt(3));
  return [0.3 * y, -Math.sqrt(1 - 0.09) * y];
};
/** matice proudů svorek z napětí: sousledná Y1, zpětná Y2, nulová 0 (uzel vinutí není vyveden) – prvky cirkulantu pro posun 0, 1, 2 */
export function terminal(Y1: Cx, Y2: Cx): [Cx, Cx, Cx] {
  const c = -0.5;
  const s = Math.sqrt(3) / 2;
  const mul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  // I_j = (1/3) Σ_k (Y1·a^(k−j) + Y2·a^(j−k)) U_k, a = e^(j120°)
  return ([[1, 0], [c, s], [c, -s]] as Cx[]).map((w): Cx => {
    const [p, q] = [mul(Y1, w), mul(Y2, [w[0], -w[1]])];
    return [(p[0] + q[0]) / 3, (p[1] + q[1]) / 3];
  }) as [Cx, Cx, Cx];
}
