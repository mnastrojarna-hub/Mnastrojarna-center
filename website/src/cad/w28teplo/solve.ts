/**
 * SI28-03: vedení tepla v dílu na čtyřstěnech pevnostního výpočtu (kvadratický průběh teploty). Čisté funkce bez jádra.
 *
 * Jednotky: mm, W, °C, s; vodivost W/(mm·K), ρc J/(mm³·K), součinitel přestupu W/(mm²·K), tok W/mm².
 * Ustálený stav: K T = F sdruženými gradienty (souměrný Gauss–Seidel). Ohřev v čase: dvoustupňová metoda SDIRK2
 * (Alexander 1977, γ = 1 − 1/√2) s krokem podle odhadu chyby; tepelná kapacita soustředěná do uzlů (Hinton, Rock, Zienkiewicz 1976).
 */
import type { TetMesh } from "../w28pevnost/mesh";
import { dot, grad, pattern, SH, SolveError, TRI } from "../w28pevnost/solve";

export type HeatMat = { /** W/(mm·K) */ k: number; /** J/(mm³·K) */ rc: number };
export type Bound =
  /** daná teplota °C */
  | { kind: "temp"; faces: number[]; t: number }
  /** tok do dílu W/mm² */
  | { kind: "flux"; faces: number[]; q: number }
  /** výkon do dílu W rozložený na plochy */
  | { kind: "power"; faces: number[]; p: number }
  /** přestup do okolí W/(mm²·K), °C */
  | { kind: "conv"; faces: number[]; h: number; t: number };

export type System = {
  n: number;
  ptr: Int32Array;
  col: Int32Array;
  /** vedení a přestup */
  a: Float64Array;
  f: Float64Array;
  /** ρcV uzlů J/K */
  cap: Float64Array;
  /** dané teploty (NaN = počítá se) */
  fix: Float64Array;
  /** pro každou podmínku: teplo do dílu z teplot uzlů [W] */
  flow: (T: Float64Array, stored?: Float64Array) => number[];
  area: number[];
};

const find = (s: { ptr: Int32Array; col: Int32Array }, i: number, j: number): number => {
  let [a, b] = [s.ptr[i], s.ptr[i + 1] - 1];
  while (a < b) {
    const c = (a + b) >> 1;
    if (s.col[c] < j) a = c + 1;
    else b = c;
  }
  return a;
};

/** body vnějších trojúhelníků ploch: tvarové funkce, dílek plochy a uzly */
function surf(m: TetMesh, faces: readonly number[], put: (n: number[], dA: number, ids: number[]) => void): number {
  const F = new Set(faces);
  let area = 0;
  for (let i = 0; i < m.bf.length; i++) {
    if (!F.has(m.bf[i])) continue;
    const ids = [0, 1, 2, 3, 4, 5].map((k) => m.bt[6 * i + k]);
    for (const [s, t, w] of TRI) {
      const r = 1 - s - t;
      const n = [r * (2 * r - 1), s * (2 * s - 1), t * (2 * t - 1), 4 * r * s, 4 * s * t, 4 * t * r];
      const ds = [1 - 4 * r, 4 * s - 1, 0, 4 * (r - s), 4 * t, -4 * t];
      const dt = [1 - 4 * r, 0, 4 * t - 1, -4 * s, 4 * s, 4 * (r - t)];
      const [u, v] = [[0, 0, 0], [0, 0, 0]];
      ids.forEach((p, k) => {
        for (let q = 0; q < 3; q++) {
          u[q] += ds[k] * m.x[3 * p + q];
          v[q] += dt[k] * m.x[3 * p + q];
        }
      });
      const dA = (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) * w) / 2;
      area += dA;
      put(n, dA, ids);
    }
  }
  if (!area) throw new SolveError("face");
  return area;
}

/** `source` = teplo vznikající rovnoměrně v celém dílu [W] */
export function assemble(m: TetMesh, mat: HeatMat, bounds: readonly Bound[], source = 0): System {
  const { ptr, col, n } = pattern(m);
  const E = m.el.length / 10;
  const a = new Float64Array(col.length);
  const f = new Float64Array(n);
  const cap = new Float64Array(n);
  const g = new Float64Array(30);
  const ke = new Float64Array(100);
  for (let e = 0; e < E; e++) {
    ke.fill(0);
    let vol = 0;
    for (const sh of SH) {
      const w = grad(m.x, m.el, e, sh.d, g) / 24;
      vol += w;
      for (let i = 0; i < 10; i++) {
        f[m.el[10 * e + i]] += (source / m.volume) * w * sh.n[i];
        for (let j = 0; j < 10; j++) ke[10 * i + j] += w * mat.k * (g[3 * i] * g[3 * j] + g[3 * i + 1] * g[3 * j + 1] + g[3 * i + 2] * g[3 * j + 2]);
      }
    }
    for (let i = 0; i < 10; i++) {
      const p = m.el[10 * e + i];
      cap[p] += mat.rc * vol * (i < 4 ? 1 / 36 : 4 / 27);
      for (let j = 0; j < 10; j++) a[find({ ptr, col }, p, m.el[10 * e + j])] += ke[10 * i + j];
    }
  }
  const own = a.slice(); // jen vedení – z něj je teplo odvedené danou teplotou
  const load = f.slice();
  const fix = new Float64Array(n).fill(NaN);
  const owner = new Int32Array(n).fill(-1);
  const area: number[] = [];
  bounds.forEach((b, k) => {
    if (b.kind === "temp") {
      area.push(
        surf(m, b.faces, (_n, _w, ids) => {
          for (const p of ids) {
            if (owner[p] >= 0 && fix[p] !== b.t) fix[p] = (fix[p] + b.t) / 2; // společná hrana dvou různých teplot
            else fix[p] = b.t;
            if (owner[p] < 0) owner[p] = k;
          }
        }),
      );
      return;
    }
    if (b.kind === "conv") {
      area.push(
        surf(m, b.faces, (s, w, ids) =>
          ids.forEach((p, i) => {
            f[p] += b.h * b.t * w * s[i];
            ids.forEach((q, j) => (a[find({ ptr, col }, p, q)] += b.h * w * s[i] * s[j]));
          }),
        ),
      );
      return;
    }
    const A = surf(m, b.faces, () => {});
    const q = b.kind === "flux" ? b.q : b.p / A;
    surf(m, b.faces, (s, w, ids) => ids.forEach((p, i) => (f[p] += q * w * s[i])));
    area.push(A);
  });
  const flow = (T: Float64Array, stored?: Float64Array): number[] =>
    bounds.map((b, k) => {
      if (b.kind === "flux") return b.q * area[k];
      if (b.kind === "power") return b.p;
      if (b.kind === "conv") {
        let s = 0;
        surf(m, b.faces, (N, w, ids) => (s += b.h * w * (b.t - ids.reduce((x, p, i) => x + N[i] * T[p], 0))));
        return s;
      }
      // daná teplota: co chybí do rovnováhy uzlů (vedení + uložené teplo − ostatní zdroje)
      let s = 0;
      for (let i = 0; i < n; i++) {
        if (owner[i] !== k) continue;
        for (let c = ptr[i]; c < ptr[i + 1]; c++) s += own[c] * T[col[c]];
        s -= load[i];
        if (stored) s += stored[i];
      }
      return s;
    });
  // co na uzly dané teploty přinesou ostatní podmínky, odvede (nebo dodá) daná teplota
  const other = f.map((v, i) => v - load[i]);
  const conv = a.map((v, i) => v - own[i]);
  const flows = (T: Float64Array, stored?: Float64Array): number[] => {
    const q = flow(T, stored);
    for (let i = 0; i < n; i++) {
      if (owner[i] < 0) continue;
      q[owner[i]] -= other[i];
      for (let c = ptr[i]; c < ptr[i + 1]; c++) q[owner[i]] += conv[c] * T[col[c]];
    }
    return q;
  };
  return { n, ptr, col, a, f, cap, fix, flow: flows, area };
}

/** (A + diag) T = b s danými teplotami; `T` je odhad a výsledek */
export function solveLinear(s: System, b: ArrayLike<number>, T: Float64Array, diag?: ArrayLike<number>, scale = 0, tol = 1e-9): number {
  const { n, ptr, col, a, fix } = s;
  const D = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    D[i] = a[find(s, i, i)] + (diag ? diag[i] * scale : 0);
    if (fix[i] === fix[i]) T[i] = fix[i];
  }
  const free = (i: number) => fix[i] !== fix[i];
  const mul = (x: Float64Array, y: Float64Array) => {
    for (let i = 0; i < n; i++) {
      if (!free(i)) {
        y[i] = 0;
        continue;
      }
      let v = diag ? diag[i] * scale * x[i] : 0;
      for (let k = ptr[i]; k < ptr[i + 1]; k++) v += a[k] * x[col[k]];
      y[i] = v;
    }
  };
  const [r, z, p, q] = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  mul(T, q);
  let norm = 0;
  for (let i = 0; i < n; i++)
    if (free(i)) {
      r[i] = b[i] - q[i];
      // měřítko: velikost členů rovnice, ne zbytek (dobrý odhad z minulého kroku by jinak prodlužoval výpočet)
      norm += b[i] ** 2 + (D[i] * T[i]) ** 2;
    }
  norm = Math.sqrt(norm);
  const pre = () => {
    // souměrný Gauss–Seidel: (D + L) D⁻¹ (D + U) z = r; směr i zbytek mají v daných uzlech nulu
    for (let i = 0; i < n; i++) {
      if (!free(i)) {
        z[i] = 0;
        continue;
      }
      let v = r[i];
      for (let k = ptr[i]; k < ptr[i + 1] && col[k] < i; k++) v -= a[k] * z[col[k]];
      z[i] = v / D[i];
    }
    for (let i = n - 1; i >= 0; i--) {
      if (!free(i)) continue;
      let v = 0;
      for (let k = ptr[i + 1] - 1; k >= ptr[i] && col[k] > i; k--) v += a[k] * z[col[k]];
      z[i] -= v / D[i];
    }
  };
  if (Math.sqrt(dot(r, r)) <= tol * norm) return 0;
  pre();
  p.set(z);
  let rz = dot(r, z);
  for (let k = 1; k <= 6000; k++) {
    mul(p, q);
    const pq = dot(p, q);
    if (!(pq > 0)) throw new SolveError("heat");
    const al = rz / pq;
    for (let i = 0; i < n; i++) {
      T[i] += al * p[i];
      r[i] -= al * q[i];
    }
    if (Math.sqrt(dot(r, r)) <= tol * norm) return k;
    pre();
    const next = dot(r, z);
    const be = next / rz;
    rz = next;
    for (let i = 0; i < n; i++) p[i] = z[i] + be * p[i];
  }
  throw new SolveError("heat");
}

/** má teplo kudy odejít – jinak ustálený stav neexistuje */
export const hasSink = (b: readonly Bound[]): boolean => b.some((q) => q.kind === "temp" || q.kind === "conv");

export function steady(s: System): Float64Array {
  // odhad: průměr daných teplot
  let [sum, c] = [0, 0];
  for (const v of s.fix) if (v === v) [sum, c] = [sum + v, c + 1];
  const T = new Float64Array(s.n).fill(c ? sum / c : 0);
  solveLinear(s, s.f, T);
  return T;
}

export type Step = { t: number; T: Float64Array };
/**
 * Průběh od počáteční teploty `T0` do času `end` [s]. `on` dostane každý přijatý krok (pole se dál přepisuje – kopírovat).
 * `tol` = dovolená chyba kroku ve °C.
 */
export function transient(s: System, T0: ArrayLike<number>, end: number, tol: number, on: (q: Step) => void, tick?: (done: number) => void): { T: Float64Array; steps: number; rate: Float64Array } {
  const G = 1 - Math.SQRT1_2;
  const { n, cap, f, fix } = s;
  let T = Float64Array.from({ length: n }, (_, i) => (fix[i] === fix[i] ? fix[i] : T0[i]));
  let t = 0;
  // první krok: doba prohřátí jednoho uzlu
  let tau = Infinity;
  for (let i = 0; i < n; i++) if (fix[i] !== fix[i]) tau = Math.min(tau, cap[i] / s.a[find(s, i, i)]);
  let dt = Math.min(end, Math.max(tau, end * 1e-7));
  let rate = new Float64Array(n);
  on({ t: 0, T });
  const b = new Float64Array(n);
  let steps = 0;
  for (let tries = 0; t < end * (1 - 1e-12); tries++) {
    if (tries > 4000) throw new SolveError("heat");
    dt = Math.min(dt, end - t);
    const c = 1 / (G * dt);
    for (let i = 0; i < n; i++) b[i] = f[i] + cap[i] * c * T[i];
    const T1 = Float64Array.from(T, (v, i) => v + G * dt * rate[i]);
    solveLinear(s, b, T1, cap, c, 1e-8);
    const k1 = Float64Array.from(T1, (v, i) => (v - T[i]) * c);
    const B = Float64Array.from(T, (v, i) => v + (1 - G) * dt * k1[i]);
    for (let i = 0; i < n; i++) b[i] = f[i] + cap[i] * c * B[i];
    const T2 = Float64Array.from(B, (v, i) => v + G * dt * k1[i]);
    solveLinear(s, b, T2, cap, c, 1e-8);
    const k2 = Float64Array.from(T2, (v, i) => (v - B[i]) * c);
    let err = 0;
    for (let i = 0; i < n; i++) err = Math.max(err, Math.abs(k2[i] - k1[i]));
    err *= (G * dt) / tol;
    const grow = Math.min(3, Math.max(0.2, 0.9 / Math.sqrt(Math.max(err, 1e-6))));
    if (err > 1 && dt > end * 1e-9) {
      dt *= Math.min(0.7, grow);
      continue;
    }
    t = end - t - dt < end * 1e-9 ? end : t + dt;
    T = T2;
    rate = k2;
    steps++;
    on({ t, T });
    tick?.(t / end);
    dt *= grow;
  }
  return { T, steps, rate };
}
