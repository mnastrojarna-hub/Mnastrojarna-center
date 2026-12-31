/**
 * VE28-15: volná plocha (B-spline i racionální, neperiodická) z textu BREP – bod a derivace podle u, v. List lopatky má na dvou
 * hranách u přírub tisíce řídicích bodů; bez téhle plochy se jeho průsečnice zjednodušit nedaly.
 */
import type { SurfPoint } from "./slim-surface";

type Dir = { deg: number; n: number; U: Float64Array; knots: number[] };

/** nenulové bázové funkce a jejich derivace v `t`; vrátí číslo úseku */
function basis(d: Dir, t: number, N: Float64Array, D: Float64Array): number {
  const { deg, n, U } = d;
  let [lo, hi] = [deg, n];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (t < U[m]) hi = m;
    else lo = m;
  }
  while (lo > deg && U[lo] >= U[lo + 1]) lo--;
  N[0] = 1;
  for (let j = 1; j <= deg; j++) {
    // před posledním krokem jsou v N funkce o stupeň nižší: z nich je derivace
    if (j === deg)
      for (let k = 0; k <= deg; k++) {
        const a = k > 0 ? N[k - 1] / (U[lo + k] - U[lo + k - deg]) : 0;
        const b = k < deg ? N[k] / (U[lo + k + 1] - U[lo + k + 1 - deg]) : 0;
        D[k] = deg * (a - b);
      }
    let s = 0;
    for (let k = 0; k < j; k++) {
      const [r, l] = [U[lo + k + 1] - t, t - U[lo + 1 - j + k]];
      const q = N[k] / (r + l);
      N[k] = s + r * q;
      s = l * q;
    }
    N[j] = s;
  }
  return lo;
}

/** `v` = čísla záznamu plochy druhu 9; null = periodická nebo neznámá */
export function nurbsAt(v: readonly number[]): { at: (s: number, t: number) => SurfPoint; u: number[]; v: number[] } | null {
  const [, ru, rv, pu, pv, du, dv, nu, nv, ku, kv] = v;
  if (pu || pv || !(du > 0) || !(dv > 0)) return null;
  const w = ru || rv ? 4 : 3;
  const start = 11 + nu * nv * w;
  if (v.length < start + 2 * (ku + kv) || v.some((x) => !Number.isFinite(x))) return null;
  const dir = (at: number, k: number, deg: number, n: number): Dir => {
    const U: number[] = [];
    const knots: number[] = [];
    for (let i = 0; i < k; i++) {
      knots.push(v[at + 2 * i]);
      for (let j = 0; j < v[at + 2 * i + 1]; j++) U.push(v[at + 2 * i]);
    }
    return { deg, n, U: Float64Array.from(U), knots };
  };
  const [A, B] = [dir(start, ku, du, nu), dir(start + 2 * ku, kv, dv, nv)];
  if (A.U.length !== nu + du + 1 || B.U.length !== nv + dv + 1) return null;
  // řídicí body násobené vahou, čtvrtá složka váha
  const P = new Float64Array(nu * nv * 4);
  for (let i = 0; i < nu * nv; i++) {
    const g = w === 4 ? v[11 + i * w + 3] : 1;
    for (let c = 0; c < 3; c++) P[4 * i + c] = v[11 + i * w + c] * g;
    P[4 * i + 3] = g;
  }
  const [Nu, Du, Nv, Dv] = [du, du, dv, dv].map((d) => new Float64Array(d + 1));
  const at = (s: number, t: number): SurfPoint => {
    const i0 = basis(A, s, Nu, Du) - du;
    const j0 = basis(B, t, Nv, Dv) - dv;
    const S = [0, 0, 0, 0];
    const Su = [0, 0, 0, 0];
    const Sv = [0, 0, 0, 0];
    for (let i = 0; i <= du; i++)
      for (let j = 0; j <= dv; j++) {
        const q = 4 * ((i0 + i) * nv + j0 + j);
        const [a, b, c] = [Nu[i] * Nv[j], Du[i] * Nv[j], Nu[i] * Dv[j]];
        for (let x = 0; x < 4; x++) {
          S[x] += a * P[q + x];
          Su[x] += b * P[q + x];
          Sv[x] += c * P[q + x];
        }
      }
    const g = S[3];
    const p: [number, number, number] = [S[0] / g, S[1] / g, S[2] / g];
    const der = (d: number[]): [number, number, number] => [(d[0] - d[3] * p[0]) / g, (d[1] - d[3] * p[1]) / g, (d[2] - d[3] * p[2]) / g];
    return { p, du: der(Su), dv: der(Sv) };
  };
  return { at, u: A.knots.slice(1, -1), v: B.knots.slice(1, -1) };
}
