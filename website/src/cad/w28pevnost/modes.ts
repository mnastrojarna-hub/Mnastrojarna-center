/**
 * Vlna 28, MO28-08 – vlastní kmity dílu: nejnižší vlastní čísla K x = ω² M x metodou LOBPCG se stejným předpodmíněním jako
 * u statiky. Matice hmotnosti je přesná pro prvky s rovnými hranami (konzistentní, stejný skalár pro x, y, z). Tuhnutí
 * lopatky odstředivou silou se nepočítá (skutečná frekvence roztočeného dílu je o něco vyšší).
 */
import type { TetMesh } from "./mesh";
import { dot, EDGE, holds, looseWays, mul, Precond, project, SolveError, stiffness, type Blocks, type Mat, type Support } from "./solve";

/** hmotnost: jeden skalár na blok, stejný rozvrh jako tuhost (t; hustota kg/m³ → t/mm³) */
export function massMatrix(m: TetMesh, K: Blocks, rho: number): Float64Array {
  const M = new Float64Array(K.col.length);
  const w: number[][] = Array.from({ length: 10 }, (_, i) =>
    Array.from({ length: 10 }, (_, j) => {
      if (i < 4 && j < 4) return i === j ? 6 : 1;
      if (i >= 4 && j >= 4) {
        const same = EDGE[i - 4].filter((c) => (EDGE[j - 4] as readonly number[]).includes(c)).length;
        return same === 2 ? 32 : same === 1 ? 16 : 8;
      }
      const [c, e] = i < 4 ? [i, EDGE[j - 4]] : [j, EDGE[i - 4]];
      return (e as readonly number[]).includes(c) ? -4 : -6;
    }),
  );
  const find = (i: number, j: number) => {
    let [lo, hi] = [K.ptr[i], K.ptr[i + 1] - 1];
    while (lo < hi) {
      const c = (lo + hi) >> 1;
      if (K.col[c] < j) lo = c + 1;
      else hi = c;
    }
    return lo;
  };
  const x = m.x;
  for (let e = 0; e < m.el.length; e += 10) {
    const [a, b, c, d] = [0, 1, 2, 3].map((k) => 3 * m.el[e + k]);
    const [u, v, t] = [b, c, d].map((q) => [x[q] - x[a], x[q + 1] - x[a + 1], x[q + 2] - x[a + 2]]);
    const vol = Math.abs(u[0] * (v[1] * t[2] - v[2] * t[1]) - u[1] * (v[0] * t[2] - v[2] * t[0]) + u[2] * (v[0] * t[1] - v[1] * t[0])) / 6;
    const k = (rho * 1e-12 * vol) / 420;
    for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) M[find(m.el[e + i], m.el[e + j])] += k * w[i][j];
  }
  return M;
}
const mulM = (K: Blocks, M: Float64Array, x: Float64Array, y: Float64Array) => {
  for (let i = 0; i < K.n; i++) {
    let [a, b, c] = [0, 0, 0];
    for (let k = K.ptr[i]; k < K.ptr[i + 1]; k++) {
      const j = 3 * K.col[k];
      a += M[k] * x[j];
      b += M[k] * x[j + 1];
      c += M[k] * x[j + 2];
    }
    y[3 * i] = a;
    y[3 * i + 1] = b;
    y[3 * i + 2] = c;
  }
};

/** vlastní čísla malé symetrické matice (Jacobi), vzestupně; sloupce `v` = vlastní vektory */
export function jacobi(A0: number[][]): { d: number[]; v: number[][] } {
  const n = A0.length;
  const A = A0.map((r) => r.slice());
  const V: number[][] = A.map((_, i) => A.map((_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    let all = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i === j) all += A[i][j] ** 2;
    else off += A[i][j] ** 2;
    if (off <= 1e-26 * (all || 1)) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) [A[k][p], A[k][q]] = [c * A[k][p] - s * A[k][q], s * A[k][p] + c * A[k][q]];
        for (let k = 0; k < n; k++) [A[p][k], A[q][k]] = [c * A[p][k] - s * A[q][k], s * A[p][k] + c * A[q][k]];
        for (let k = 0; k < n; k++) [V[k][p], V[k][q]] = [c * V[k][p] - s * V[k][q], s * V[k][p] + c * V[k][q]];
      }
  }
  const o = A.map((_, i) => i).sort((a, b) => A[a][a] - A[b][b]);
  return { d: o.map((i) => A[i][i]), v: V.map((r) => o.map((i) => r[i])) };
}

export type Mode = { /** Hz */ f: number; /** posunutí uzlů, největší = 1 */ u: Float64Array };
export type Modes = { modes: Mode[]; /** díl bez podpor: šest pohybů tuhého tělesa vynecháno */ free: boolean; steps: number };

export function solveModes(m: TetMesh, mat: Mat, sup: readonly Support[], want = 6): Modes {
  const K = stiffness(m, mat);
  const n = 3 * K.n;
  const hold = holds(m, sup);
  const loose = looseWays(m.x, hold);
  if (loose && sup.length) throw new SolveError("loose");
  const M = massMatrix(m, K, mat.rho);
  // volný díl: posun spektra o malou hodnotu, ať je soustava řešitelná; tuhé pohyby jsou pak na začátku
  let shift = 0;
  if (loose) {
    let d = 0;
    for (let k = 0; k < 3; k++) {
      let [lo, hi] = [Infinity, -Infinity];
      for (let i = k; i < m.x.length; i += 3) [lo, hi] = [Math.min(lo, m.x[i]), Math.max(hi, m.x[i])];
      d += (hi - lo) ** 2;
    }
    shift = (0.02 * mat.E) / (mat.rho * 1e-12) / d;
    for (let k = 0; k < M.length; k++) for (const q of [0, 4, 8]) K.a[9 * k + q] += shift * M[k];
  }
  const nev = want + loose;
  const p = nev + Math.min(4, 2 + (nev >> 2));
  const P = new Precond(K, m.x, hold);
  type V = { x: Float64Array; K: Float64Array; M: Float64Array };
  const make = (x: Float64Array): V => {
    const v = { x, K: new Float64Array(n), M: new Float64Array(n) };
    mul(K, x, v.K);
    mulM(K, M, x, v.M);
    return v;
  };
  let seed = 1234567;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5;
  // první odhad: předpodmíněné náhodné síly
  let X = Array.from({ length: p }, () => {
    const b = Float64Array.from({ length: n }, rnd);
    project(hold, b);
    const z = new Float64Array(n);
    P.apply(b, z);
    return make(z);
  });
  let D: V[] = [];
  let lam: number[] = [];
  const mix = (S: V[], c: number[]): V => {
    const v = { x: new Float64Array(n), K: new Float64Array(n), M: new Float64Array(n) };
    S.forEach((s, j) => {
      const a = c[j];
      if (!a) return;
      for (let i = 0; i < n; i++) {
        v.x[i] += a * s.x[i];
        v.K[i] += a * s.K[i];
        v.M[i] += a * s.M[i];
      }
    });
    return v;
  };
  /** Rayleigh–Ritz: koeficienty nejnižších vektorů podprostoru S */
  const ritz = (S: V[]): { d: number[]; c: number[][] } => {
    const sc = S.map((s) => 1 / Math.sqrt(Math.max(dot(s.x, s.M), 1e-300)));
    const G = S.map((a, i) => S.map((b, j) => (j < i ? 0 : dot(a.x, b.M) * sc[i] * sc[j])));
    const A = S.map((a, i) => S.map((b, j) => (j < i ? 0 : dot(a.x, b.K) * sc[i] * sc[j])));
    for (let i = 0; i < S.length; i++) for (let j = 0; j < i; j++) [G[i][j], A[i][j]] = [G[j][i], A[j][i]];
    // skoro závislé směry se vynechají
    const g = jacobi(G);
    const keep = g.d.map((_, i) => i).filter((i) => g.d[i] > 1e-10);
    const T = S.map((_, i) => keep.map((k) => g.v[i][k] / Math.sqrt(g.d[k])));
    const AT = A.map((r) => keep.map((_, k) => r.reduce((a, v, j) => a + v * T[j][k], 0)));
    const e = jacobi(keep.map((_, a) => keep.map((_, b) => T.reduce((s, r, i) => s + r[a] * AT[i][b], 0))));
    return { d: e.d.slice(0, p), c: Array.from({ length: Math.min(p, keep.length) }, (_, q) => S.map((_, i) => sc[i] * T[i].reduce((a, v, k) => a + v * e.v[k][q], 0))) };
  };
  const r0 = ritz(X);
  X = r0.c.map((c) => mix(X, c));
  lam = r0.d;
  let steps = 0;
  for (; steps < 400; steps++) {
    const W: V[] = [];
    let worst = 0;
    X.forEach((v, k) => {
      const r = new Float64Array(n);
      let [rr, kk] = [0, 0];
      for (let i = 0; i < n; i++) r[i] = v.K[i] - lam[k] * v.M[i];
      project(hold, r);
      for (let i = 0; i < n; i++) {
        rr += r[i] * r[i];
        kk += (lam[k] * v.M[i]) ** 2;
      }
      const e = Math.sqrt(rr / kk);
      if (k < nev) worst = Math.max(worst, e);
      if (e < 2e-4) return;
      const z = new Float64Array(n);
      P.apply(r, z);
      W.push(make(z));
    });
    if (worst < 1e-3) break;
    const S = [...X, ...W, ...D];
    const q = ritz(S);
    // směr posledního kroku = příspěvek mimo X
    D = q.c.map((c) => mix(S, c.map((v, i) => (i < X.length ? 0 : v))));
    X = q.c.map((c) => mix(S, c));
    lam = q.d;
  }
  if (steps === 400) throw new SolveError("modes");
  return {
    free: loose > 0,
    steps,
    modes: X.slice(loose, nev).map((v, k) => {
      let t = 0;
      for (let i = 0; i < n; i += 3) t = Math.max(t, Math.hypot(v.x[i], v.x[i + 1], v.x[i + 2]));
      return { f: Math.sqrt(Math.max(0, lam[loose + k] - shift)) / (2 * Math.PI), u: v.x.map((c) => c / t) };
    }),
  };
}
