/**
 * Otáčení dvojice kolem společné osy rozhodnuté přesně (čep v ojnici, klika v rámu): každý bod si při něm drží vzdálenost `r` od
 * osy i výšku `z` podél ní. Nekříží-li se meridiánové průměty (r, z) ploch obou dílů, hranice se při žádném natočení neprotnou
 * a díly, které do sebe nezasahují na začátku, do sebe nezajedou nikdy – ani když po sobě kloužou čelem nebo v díře stejného Ø.
 * Dřív takový pohyb končil jako „nepotvrzeno, víc kroků nepomůže“. Čisté funkce bez jádra; průměty dodá w28pohyb/spin-kernel.ts.
 */
import type { Vec3 } from "../types";

export type SpinRt = { R: number[]; t: Vec3 };
/** osa otáčení: bod a směr v souřadnicích A a týž bod a směr v souřadnicích B */
export type SpinAxis = { a: Vec3; ua: Vec3; b: Vec3; ub: Vec3; /** sinus natočení, ze kterého je osa určena (větší = přesnější) */ sin: number };
/** kousek plochy: rozsah r a z [mm] (válec kolem osy: r0 = r1, rovina napříč osou: z0 = z1) a úhlu kolem osy [rad] (f1 ≥ f0, šířka ≤ 2π) */
export type Cell = [r0: number, r1: number, z0: number, z1: number, f0: number, f1: number];
/** natočení B vůči A kolem osy, při kterých díly do sebe nezasáhnou: [od, do] kolem výchozího natočení; ∞ = jakékoli */
export type SpinRange = [number, number];

/** přesnost důkazu [mm]: o tolik se smí lišit osa, poloměr i čelo, aby šlo stále o dotyk */
export const SPIN_TOL = 1e-3;

const ap = (R: number[], v: Vec3): Vec3 => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
const apT = (R: number[], v: Vec3): Vec3 => [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** osa otočení mezi polohami r0 → r1 (B v souřadnicích A); null = bez natočení, nebo se díl zároveň posouvá podél osy */
export function spinAxis(r0: SpinRt, r1: SpinRt): SpinAxis | null {
  // R = R1·R0ᵀ, x1 = R·x0 + w
  const R = new Array<number>(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = r1.R[i * 3] * r0.R[j * 3] + r1.R[i * 3 + 1] * r0.R[j * 3 + 1] + r1.R[i * 3 + 2] * r0.R[j * 3 + 2];
  const s: Vec3 = [(R[7] - R[5]) / 2, (R[2] - R[6]) / 2, (R[3] - R[1]) / 2];
  const sin = Math.hypot(...s);
  const cos = (R[0] + R[4] + R[8] - 1) / 2;
  // pod 0,01° je osa z rozdílu poloh jen šum; u půlotáčky ji sinus neurčí (úsek se půlí)
  if (sin < 2e-4) return null;
  const u: Vec3 = [s[0] / sin, s[1] / sin, s[2] / sin];
  const w = sub(r1.t, ap(R, r0.t));
  if (Math.abs(dot(w, u)) > SPIN_TOL) return null;
  // bod osy: (I − R)·p = w ⟂ u → p = ½·(w + cot(θ/2)·u × w)
  const k = (1 + cos) / sin;
  const uw = cross(u, w);
  const p: Vec3 = [(w[0] + k * uw[0]) / 2, (w[1] + k * uw[1]) / 2, (w[2] + k * uw[2]) / 2];
  return { a: p, ua: u, b: apT(r0.R, sub(p, r0.t)), ub: apT(r0.R, u), sin };
}

/** drží poloha `r` osu B na ose A (jen natočení kolem ní)? Vzdálený bod `reach` mm podél osy se smí lišit nejvýš o toleranci. */
export function onAxis(ax: SpinAxis, r: SpinRt, reach: number): boolean {
  const at = (s: number): number => {
    const q = ap(r.R, [ax.b[0] + ax.ub[0] * s, ax.b[1] + ax.ub[1] * s, ax.b[2] + ax.ub[2] * s]);
    return Math.hypot(q[0] + r.t[0] - ax.a[0] - ax.ua[0] * s, q[1] + r.t[1] - ax.a[1] - ax.ua[1] * s, q[2] + r.t[2] - ax.a[2] - ax.ua[2] * s);
  };
  return at(0) <= SPIN_TOL && at(reach) <= SPIN_TOL && at(-reach) <= SPIN_TOL;
}

const TURN = 2 * Math.PI;
/** směry, od kterých se měří úhel kolem osy `u` */
export function spinBasis(u: Vec3): [Vec3, Vec3] {
  const e = cross(u, Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
  const l = Math.hypot(...e);
  const e1: Vec3 = [e[0] / l, e[1] / l, e[2] / l];
  return [e1, cross(u, e1)];
}
/** natočení B vůči A kolem osy v poloze `r` [rad]: bod B s úhlem f leží v A na úhlu f + natočení */
export function spinAngleOf(ax: SpinAxis, r: SpinRt): number {
  const [e1, e2] = spinBasis(ax.ua);
  const q = ap(r.R, spinBasis(ax.ub)[0]);
  return Math.atan2(dot(q, e2), dot(q, e1));
}
/** `v` o celé otáčky co nejblíž k `to` */
export const nearTurn = (v: number, to: number) => v - TURN * Math.round((v - to) / TURN);

/**
 * Rozsah natočení kolem `at`, při kterém se plochy A a B neprotnou; null = hned v `at` to zaručit nejde. Kousky, jejichž (r, z) se
 * nekříží (i dotyk na kraji, shodný válec nebo shodná rovina), nevadí při žádném natočení; ostatní zakážou úsek úhlů.
 */
export function freeSpin(A: readonly Cell[], B: readonly Cell[], at: number, tol = SPIN_TOL): SpinRange | null {
  const P = [...A].sort((x, y) => x[2] - y[2]);
  const Q = [...B].sort((x, y) => x[2] - y[2]);
  let [lo, hi] = [-Infinity, Infinity];
  /** false = zakázaný úsek obsahuje `at` */
  const ban = (a: Cell, b: Cell): boolean => {
    if (!(a[0] < b[1] - tol && b[0] < a[1] - tol && a[2] < b[3] - tol && b[2] < a[3] - tol)) return true;
    const e = Math.min(0.1, tol / Math.max(tol, a[0], b[0]));
    const from = a[4] - b[5] + e;
    const w = a[5] - b[4] - e - from;
    if (w <= 0) return true;
    if (w >= TURN) return false;
    // zakázaný úsek [f, f + w] opakovaný po otáčkách: nejbližší nad a pod `at`
    const f = from - TURN * Math.floor((from - at) / TURN); // první začátek ≥ at
    if (f - TURN + w > at) return false;
    hi = Math.min(hi, f);
    lo = Math.max(lo, f - TURN + w);
    return true;
  };
  // zametání podle z: v `live` jsou kousky, které ještě neskončily
  let [i, j] = [0, 0];
  let [la, lb]: [Cell[], Cell[]] = [[], []];
  while (i < P.length || j < Q.length) {
    const fromA = j >= Q.length || (i < P.length && P[i][2] <= Q[j][2]);
    const c = fromA ? P[i++] : Q[j++];
    const other = (fromA ? lb : la).filter((x) => x[3] > c[2] - tol);
    if (fromA) lb = other;
    else la = other;
    for (const x of other) if (!(fromA ? ban(c, x) : ban(x, c))) return null;
    (fromA ? la : lb).push(c);
  }
  return [lo, hi];
}

/** úhlový rozsah trojúhelníku kolem osy v počátku [rad]; celý kruh, leží-li osa v něm */
export function triF(p: readonly [number, number][], r0: number): [number, number] {
  if (r0 <= 1e-9) return [-Math.PI, Math.PI];
  const f = Math.atan2(p[0][1], p[0][0]);
  const g = [0, 1, 2].map((i) => nearTurn(Math.atan2(p[i][1], p[i][0]), f));
  return [Math.min(...g), Math.max(...g)];
}

/** rozsah vzdálenosti trojúhelníku (v rovině napříč osou, osa v počátku) od osy */
export function triR(p: readonly [number, number][]): [number, number] {
  const rs = p.map(([x, y]) => Math.hypot(x, y));
  let inside = 0;
  let lo = Math.min(...rs);
  for (let i = 0; i < 3; i++) {
    const [a, b] = [p[i], p[(i + 1) % 3]];
    const d = [b[0] - a[0], b[1] - a[1]];
    const l2 = d[0] * d[0] + d[1] * d[1];
    const t = l2 > 0 ? Math.max(0, Math.min(1, -(a[0] * d[0] + a[1] * d[1]) / l2)) : 0;
    lo = Math.min(lo, Math.hypot(a[0] + d[0] * t, a[1] + d[1] * t));
    inside += Math.sign(a[0] * b[1] - a[1] * b[0]);
  }
  return [Math.abs(inside) === 3 ? 0 : lo, Math.max(...rs)];
}
