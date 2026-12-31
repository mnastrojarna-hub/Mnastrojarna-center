/** MO28-06: držení a vyvážení volně rotujícího dílu – odstředivé síly jsou v rovnováze samy, díl nepotřebuje podporu. */
import type { TetMesh, V3 } from "./mesh";
import { vol6 } from "./mesh";
import { freeHold, holds, loadVector, looseWays, solveStatic, SolveError, type Loads, type Mat, type Result, type Support } from "./solve";

const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** hmotnost uzlů (podle objemu prvků) a těžiště */
function lumps(m: TetMesh): { w: Float64Array; c: V3; total: number } {
  const w = new Float64Array(m.x.length / 3);
  const c: V3 = [0, 0, 0];
  let total = 0;
  for (let e = 0; e < m.el.length; e += 10) {
    const v = vol6(m.x, m.el[e], m.el[e + 1], m.el[e + 2], m.el[e + 3]) / 6;
    total += v;
    for (let k = 0; k < 4; k++) {
      w[m.el[e + k]] += v / 4;
      for (let i = 0; i < 3; i++) c[i] += (v / 4) * m.x[3 * m.el[e + k] + i];
    }
  }
  return { w, c: c.map((q) => q / total) as V3, total };
}

/** celý díl bez podpor: tři pomocné body, z posunutí se odečte pohyb dílu jako celku; nevyvážený díl výpočet odmítne */
export function solveFree(m: TetMesh, mat: Mat, loads: Loads): Result {
  const { w, c } = lumps(m);
  const f = loadVector(m, mat, loads);
  const n = m.x.length / 3;
  const at = (i: number): V3 => [m.x[3 * i] - c[0], m.x[3 * i + 1] - c[1], m.x[3 * i + 2] - c[2]];
  const F = [0, 0, 0];
  const M = [0, 0, 0];
  let [sum, size] = [0, 0];
  for (let i = 0; i < n; i++) {
    const q = f.subarray(3 * i, 3 * i + 3);
    const r = at(i);
    cross(r, q).forEach((v, k) => (M[k] += v));
    for (let k = 0; k < 3; k++) F[k] += q[k];
    sum += Math.hypot(...q);
    size = Math.max(size, Math.hypot(...r));
  }
  if (Math.hypot(...F) > 0.01 * sum || Math.hypot(...M) > 0.01 * sum * size) throw new SolveError("unbalanced");
  const r = solveStatic(m, mat, [], loads, freeHold(m));
  // pohyb dílu jako celku: posun těžiště a natočení (setrvačnost I · ω = Σ w r × u)
  const T = [0, 0, 0];
  const L = [0, 0, 0];
  const I = [0, 0, 0].map(() => [0, 0, 0]);
  let W = 0;
  for (let i = 0; i < n; i++) {
    if (!w[i]) continue;
    const p = at(i);
    const u = r.u.subarray(3 * i, 3 * i + 3);
    W += w[i];
    for (let k = 0; k < 3; k++) T[k] += w[i] * u[k];
    cross(p, u).forEach((v, k) => (L[k] += w[i] * v));
    const q = p[0] ** 2 + p[1] ** 2 + p[2] ** 2;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) I[a][b] += w[i] * ((a === b ? q : 0) - p[a] * p[b]);
  }
  const det = (A: number[][]) => A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
  const D = det(I);
  const o = [0, 1, 2].map((k) => (D ? det(I.map((row, a) => row.map((v, b) => (b === k ? L[a] : v)))) / D : 0));
  let [best, node] = [-1, 0];
  for (let i = 0; i < n; i++) {
    const turn = cross(o, at(i));
    for (let k = 0; k < 3; k++) r.u[3 * i + k] -= T[k] / W + turn[k];
    const v = Math.hypot(r.u[3 * i], r.u[3 * i + 1], r.u[3 * i + 2]);
    if (v > best) [best, node] = [v, i];
  }
  return { ...r, uMax: { v: best, at: node }, reaction: [0, 0, 0] };
}

/** výsek mezi rovinami souměrnosti (`cuts`); bez podpory proti posunu podél osy se drží jedním bodem; `times` = kolikrát je výsek v dílu */
export function solveSector(m: TetMesh, mat: Mat, sup: readonly Support[], loads: Loads, cuts: readonly number[], axis: V3, times: number): Result {
  const all = [...sup, { faces: [...cuts], slide: true }];
  const hold = holds(m, all);
  const pin = looseWays(m.x, hold) === 1 ? hold.findIndex((h) => !h) : -1;
  if (pin >= 0) {
    const l = Math.hypot(...axis);
    hold[pin] = Float64Array.from({ length: 9 }, (_, k) => (k % 4 ? 0 : 1) - (axis[Math.floor(k / 3)] * axis[k % 3]) / (l * l));
    const f = loadVector(m, mat, loads);
    let [along, sum] = [0, 0];
    for (let i = 0; i < f.length; i += 3) {
      along += (f[i] * axis[0] + f[i + 1] * axis[1] + f[i + 2] * axis[2]) / l;
      sum += Math.hypot(f[i], f[i + 1], f[i + 2]);
    }
    if (Math.abs(along) > 0.01 * sum) throw new SolveError("unbalanced");
  }
  const r = solveStatic(m, mat, all, loads, hold);
  // příčné složky se po celém dílu vyruší, podél osy se sečtou
  const l = Math.hypot(...axis);
  const a = pin >= 0 ? 0 : (r.reaction[0] * axis[0] + r.reaction[1] * axis[1] + r.reaction[2] * axis[2]) / l;
  return { ...r, reaction: axis.map((c) => (a * times * c) / l) as V3 };
}
