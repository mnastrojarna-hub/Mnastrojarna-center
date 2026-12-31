/**
 * VE28-10: plochy z textu BREP pro dotažení průnikové křivky přesně na obě plochy (`slim-brep.ts`). Rovina, válec, kužel, koule,
 * anuloid, vytažený profil (přímka, kružnice, spline) a volná plocha (`slim-nurbs.ts`); jiná plocha = `null` a hrana zůstane, jak je.
 */
import { nurbsAt } from "./slim-nurbs";
import { readSpline } from "./slim-spline";

type V3 = [number, number, number];
/** bod a derivace podle u, v */
export type SurfPoint = { p: V3; du: V3; dv: V3 };
export type Surf = (u: number, v: number) => SurfPoint;

/** profil vytažené plochy jako spline s uzly, kde se mění křivost */
export type Profile = { knots: number[]; period: number };
/** `cross` = totéž ve směru v (jen volná plocha) */
export type SurfaceOf = { at: Surf; profile: Profile | null; cross?: Profile | null };

const numbers = (L: readonly string[], from: number, need: number): number[] => {
  const out: number[] = [];
  for (let i = from; i < L.length && out.length < need; i++) for (const w of L[i].trim().split(/\s+/)) if (w) out.push(+w);
  return out;
};
const v3 = (n: ArrayLike<number>, i: number): V3 => [n[i], n[i + 1], n[i + 2]];
/** a·x + b·y + c·z */
const mix = (a: number, x: V3, b: number, y: V3, c = 0, z: V3 = x): V3 => [a * x[0] + b * y[0] + c * z[0], a * x[1] + b * y[1] + c * z[1], a * x[2] + b * y[2] + c * z[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** spline profil: bod a derivace; uzavřený se počítá po periodě */
function splineProfile(n: readonly number[]): { at: (u: number) => [V3, V3]; profile: Profile } | null {
  const c = readSpline(n, 3);
  if (!c) return null;
  const [, , closed, deg, np, nk] = n;
  const base = Array.from({ length: nk }, (_, i) => n[6 + np * 3 + 2 * i]);
  const T = base[nk - 1] - base[0];
  const U = c.knots;
  const q = c.poles.length / 3;
  const P = Array.from({ length: q }, (_, i) => v3(c.poles, 3 * i));
  const at = (u0: number): [V3, V3] => {
    const u = closed ? u0 - Math.floor((u0 - base[0]) / T) * T : u0;
    let [lo, hi] = [deg, q];
    while (hi - 1 > lo && U[hi - 1] >= U[q]) hi--;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (u < U[mid]) hi = mid;
      else lo = mid;
    }
    // de Boor; derivace z předposledního kroku
    const D = Array.from({ length: deg + 1 }, (_, j) => [...P[lo - deg + j]] as V3);
    let d: V3 = [0, 0, 0];
    for (let r = 1; r <= deg; r++) {
      if (r === deg) {
        const h = U[lo + 1] - U[lo];
        d = mix(deg / h, D[deg], -deg / h, D[deg - 1]);
      }
      for (let j = deg; j >= r; j--) {
        const i = lo - deg + j;
        const a = (u - U[i]) / (U[i + deg - r + 1] - U[i]);
        D[j] = mix(1 - a, D[j - 1], a, D[j]);
      }
    }
    return [D[deg], d];
  };
  return { at, profile: { knots: base, period: closed ? T : 0 } };
}

export function surfaceAt(L: readonly string[], from: number): SurfaceOf | null {
  const kind = +L[from].trim().split(/\s+/, 1)[0];
  const n = numbers(L, from, 15);
  const [O, N, X, Y] = [v3(n, 1), v3(n, 4), v3(n, 7), v3(n, 10)];
  const [R, k] = [n[13], n[14]];
  const plain = (at: Surf): SurfaceOf => ({ at, profile: null });
  const ring = (u: number): [V3, V3] => [mix(Math.cos(u), X, Math.sin(u), Y), mix(-Math.sin(u), X, Math.cos(u), Y)];
  switch (kind) {
    case 1:
      return plain((u, v) => ({ p: add(O, mix(u, X, v, Y)), du: X, dv: Y }));
    case 2:
      return plain((u, v) => {
        const [e, t] = ring(u);
        return { p: add(O, mix(R, e, v, N)), du: mix(R, t, 0, N), dv: N };
      });
    case 3: {
      const [s, c] = [Math.sin(k), Math.cos(k)];
      return plain((u, v) => {
        const [e, t] = ring(u);
        const q = R + v * s;
        return { p: add(O, mix(q, e, v * c, N)), du: mix(q, t, 0, N), dv: mix(s, e, c, N) };
      });
    }
    case 4:
      return plain((u, v) => {
        const [e, t] = ring(u);
        const [s, c] = [Math.sin(v), Math.cos(v)];
        return { p: add(O, mix(R * c, e, R * s, N)), du: mix(R * c, t, 0, N), dv: mix(-R * s, e, R * c, N) };
      });
    case 5:
      return plain((u, v) => {
        const [e, t] = ring(u);
        const [s, c] = [Math.sin(v), Math.cos(v)];
        return { p: add(O, mix(R + k * c, e, k * s, N)), du: mix(R + k * c, t, 0, N), dv: mix(-k * s, e, k * c, N) };
      });
    case 6: {
      const D = v3(n, 1);
      const b = numbers(L, from + 1, 14);
      if (b[0] === 1) {
        const [A, T] = [v3(b, 1), v3(b, 4)];
        return plain((u, v) => ({ p: add(A, mix(u, T, v, D)), du: T, dv: D }));
      }
      if (b[0] === 2) {
        const [C, x, y, r] = [v3(b, 1), v3(b, 7), v3(b, 10), b[13]];
        return plain((u, v) => ({ p: add(C, mix(r * Math.cos(u), x, r * Math.sin(u), y, v, D)), du: mix(-r * Math.sin(u), x, r * Math.cos(u), y), dv: D }));
      }
      if (b[0] !== 7) return null;
      const c = splineProfile(numbers(L, from + 1, 6 + b[4] * (3 + b[1]) + 2 * b[5]));
      if (!c) return null;
      return {
        profile: c.profile,
        at: (u, v) => {
          const [p, d] = c.at(u);
          return { p: mix(1, p, v, D), du: d, dv: D };
        },
      };
    }
    case 9: {
      const h = numbers(L, from, 11);
      const f = nurbsAt(numbers(L, from, 11 + h[7] * h[8] * (h[1] || h[2] ? 4 : 3) + 2 * (h[9] + h[10])));
      const joins = (knots: number[]): Profile | null => (knots.length ? { knots, period: 0 } : null);
      return f && { at: f.at, profile: joins(f.u), cross: joins(f.v) };
    }
    default:
      return null;
  }
}

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** soustava 4 × 4 s výběrem hlavního prvku; null = singulární */
function solve4(M: number[][]): number[] | null {
  for (let c = 0; c < 4; c++) {
    let top = c;
    for (let r = c + 1; r < 4; r++) if (Math.abs(M[r][c]) > Math.abs(M[top][c])) top = r;
    if (!(Math.abs(M[top][c]) > 1e-12)) return null;
    [M[c], M[top]] = [M[top], M[c]];
    for (let r = c + 1; r < 4; r++) {
      const f = M[r][c] / M[c][c];
      if (f) for (let k = c; k < 5; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = [0, 0, 0, 0];
  for (let r = 3; r >= 0; r--) {
    let s = M[r][4];
    for (let k = r + 1; k < 4; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

/** nejmenší sklon ploch (sinus úhlu normál), při kterém je průnik určen dost pevně */
const CROSSING = 0.02;

/**
 * Dotáhne vzorek `[x y z u1 v1 u2 v2]` na místě přesně na obě plochy kolmo k průniku (bod se po křivce neposune) a vrátí jednotkovou tečnu
 * průniku; null = plochy se tu skoro dotýkají nebo výpočet nekonverguje.
 */
export function polish(a: Surf, b: Surf, row: Float64Array): V3 | null {
  const from: V3 = [row[0], row[1], row[2]];
  let t: V3 | null = null;
  for (let i = 0; i < 8; i++) {
    const [A, B] = [a(row[3], row[4]), b(row[5], row[6])];
    if (!t) {
      const [n, m] = [cross(A.du, A.dv), cross(B.du, B.dv)];
      const w = cross(n, m);
      const size = Math.hypot(...w);
      if (!(size > CROSSING * Math.hypot(...n) * Math.hypot(...m))) return null;
      t = [w[0] / size, w[1] / size, w[2] / size];
    }
    const M = [0, 1, 2].map((k) => [A.du[k], A.dv[k], -B.du[k], -B.dv[k], B.p[k] - A.p[k]]);
    M.push([dot(A.du, t), dot(A.dv, t), 0, 0, dot(from, t) - dot(A.p, t)]);
    const gap = Math.hypot(M[0][4], M[1][4], M[2][4]);
    if (i > 0 && gap < 1e-11 * (1 + Math.hypot(...A.p))) {
      for (let k = 0; k < 3; k++) row[k] = (A.p[k] + B.p[k]) / 2;
      const [n, m] = [cross(A.du, A.dv), cross(B.du, B.dv)];
      const w = cross(n, m);
      const size = Math.hypot(...w);
      return [w[0] / size, w[1] / size, w[2] / size];
    }
    const x = solve4(M);
    if (!x) return null;
    for (let k = 0; k < 4; k++) row[3 + k] += x[k];
  }
  return null;
}
