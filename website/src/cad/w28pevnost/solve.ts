/**
 * MO28-08: statický výpočet pevnosti (lineární pružnost, čtyřstěny s kvadratickým průběhem posunutí). Čisté funkce bez jádra.
 *
 * Jednotky: mm, N, MPa, hustota kg/m³, úhlová rychlost rad/s. Soustava se řeší sdruženými gradienty; předpodmínění je
 * souměrný Gauss–Seidel a hrubá soustava z pohybů tuhých kousků sítě (Notay 2010) – počet kroků pak neroste se štíhlostí dílu.
 */
import { tick } from "./progress";
import { inPart, type Box } from "./face-part";
import type { TetMesh, V3 } from "./mesh";

export type Mat = { E: number; nu: number; /** kg/m³ */ rho: number; /** 1/K */ alpha?: number };
export type Loads = {
  /** síla [N] rozložená rovnoměrně na plochu */
  force?: { faces: number[]; box?: Box; f: V3; /** skutečné těžiště ploch (job.ts) */ at?: V3 }[];
  /** tlak [MPa] kolmo na plochu; kladný tlačí do materiálu */
  pressure?: { faces: number[]; box?: Box; p: number }[];
  /** krouticí / ohybový moment (N·mm) rozložený po plochách tečným tlakem úměrným vzdálenosti od těžiště ploch */
  moment?: { faces: number[]; box?: Box; m: V3 }[];
  /** tíhové nebo jiné zrychlení [m/s²] */
  accel?: V3;
  /** otáčení kolem osy [rad/s] – odstředivé síly */
  spin?: { p: V3; d: V3; w: number };
  /** tah lopatek [N, součet velikostí přes všechny]: tlačí na boky drážek, které míří k ose otáčení; bez takových boků rovnoměrně od osy */
  pull?: { faces: number[]; f: number; /** kolik jich je */ count?: number }[];
  /** ohřátí celého dílu [K] */
  dT?: number;
  /** vlna 28 (SI28-03): ohřátí v uzlech [K] z výpočtu tepla; v prvku se bere lineárně z rohů – stejně jako poměrné prodloužení */
  temp?: ArrayLike<number>;
  /** tlak na povrchu z výpočtu proudění (SI28-10): středy trojúhelníků [mm], plocha dílu a tlak [MPa]; kladný tlačí do materiálu */
  skin?: { x: ArrayLike<number>; f: ArrayLike<number>; p: ArrayLike<number>; /** vzdálenost nejvzdálenějšího vrcholu od středu mm; část plochy dál od dat zůstane bez tlaku */ r: ArrayLike<number> };
};
/** vetknutá plocha (`n` chybí), nebo plocha posuvná po rovině či válci (drží jen ve směru normály) */
export type Support = { faces: number[]; /** jen část ploch */ box?: Box; slide?: boolean };
export type Result = {
  /** posunutí uzlů [mm] */
  u: Float64Array;
  /** napětí v uzlech xx yy zz xy yz zx [MPa] */
  s: Float64Array;
  /** redukované napětí HMH v uzlech [MPa] */
  vm: Float64Array;
  /** největší posunutí [mm] a uzel */
  uMax: { v: number; at: number };
  /** největší redukované napětí [MPa] a uzel */
  vmMax: { v: number; at: number };
  /** reakce v podporách [N] */
  reaction: V3;
  /** odhad chyby napětí celé sítě (0–1, Zienkiewicz–Zhu) */
  error: number;
  steps: number;
  /** uzly podpor */
  held: Uint8Array;
};

export class SolveError extends Error {}

/** Gaussovy body čtyřstěnu (4 body, přesné pro kvadratický průběh posunutí a rovné hrany) */
const [ga, gb] = [0.5854101966249685, 0.1381966011250105];
const GAUSS = [[ga, gb, gb, gb], [gb, ga, gb, gb], [gb, gb, ga, gb], [gb, gb, gb, ga]];
export const EDGE = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]] as const;
/** tvarové funkce a jejich derivace podle L0…L3 */
const shape = (L: number[]): { n: number[]; d: number[][] } => ({
  n: [...L.map((l) => l * (2 * l - 1)), ...EDGE.map(([a, b]) => 4 * L[a] * L[b])],
  d: [...L.map((l, i) => [0, 1, 2, 3].map((k) => (k === i ? 4 * l - 1 : 0))), ...EDGE.map(([a, b]) => [0, 1, 2, 3].map((k) => (k === a ? 4 * L[b] : k === b ? 4 * L[a] : 0)))],
});
export const SH = GAUSS.map(shape);

/** derivace tvarových funkcí podle x, y, z v bodě prvku; vrací determinant (6× objem) */
export function grad(x: Float64Array, el: Uint32Array, e: number, d: number[][], out: Float64Array): number {
  // Jakobián podle L1…L3 (L0 = 1 − L1 − L2 − L3)
  let [a, b, c, p, q, r, u, v, w] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 10; i++) {
    const m = 3 * el[10 * e + i];
    const [d1, d2, d3] = [d[i][1] - d[i][0], d[i][2] - d[i][0], d[i][3] - d[i][0]];
    a += d1 * x[m];
    b += d1 * x[m + 1];
    c += d1 * x[m + 2];
    p += d2 * x[m];
    q += d2 * x[m + 1];
    r += d2 * x[m + 2];
    u += d3 * x[m];
    v += d3 * x[m + 1];
    w += d3 * x[m + 2];
  }
  const det = a * (q * w - r * v) - b * (p * w - r * u) + c * (p * v - q * u);
  const k = 1 / det;
  const I = [(q * w - r * v) * k, (c * v - b * w) * k, (b * r - c * q) * k, (r * u - p * w) * k, (a * w - c * u) * k, (c * p - a * r) * k, (p * v - q * u) * k, (b * u - a * v) * k, (a * q - b * p) * k];
  for (let i = 0; i < 10; i++) {
    const [d1, d2, d3] = [d[i][1] - d[i][0], d[i][2] - d[i][0], d[i][3] - d[i][0]];
    out[3 * i] = I[0] * d1 + I[1] * d2 + I[2] * d3;
    out[3 * i + 1] = I[3] * d1 + I[4] * d2 + I[5] * d3;
    out[3 * i + 2] = I[6] * d1 + I[7] * d2 + I[8] * d3;
  }
  return det;
}

/** matice po blocích 3 × 3 (řádky uzlů, sloupce vzestupně) */
export type Blocks = { n: number; ptr: Int32Array; col: Int32Array; a: Float64Array };

export function pattern(m: TetMesh): Blocks {
  const n = m.x.length / 3;
  const E = m.el.length / 10;
  const cnt = new Int32Array(n + 1);
  for (const i of m.el) cnt[i + 1]++;
  for (let i = 0; i < n; i++) cnt[i + 1] += cnt[i];
  const of = new Int32Array(m.el.length);
  const pos = cnt.slice();
  for (let e = 0; e < E; e++) for (let k = 0; k < 10; k++) of[pos[m.el[10 * e + k]]++] = e;
  const mark = new Int32Array(n).fill(-1);
  const ptr = new Int32Array(n + 1);
  const cols: Int32Array[] = [];
  const row: number[] = [];
  for (let i = 0; i < n; i++) {
    row.length = 0;
    for (let q = cnt[i]; q < cnt[i + 1]; q++)
      for (let k = 0; k < 10; k++) {
        const j = m.el[10 * of[q] + k];
        if (mark[j] === i) continue;
        mark[j] = i;
        row.push(j);
      }
    cols.push(Int32Array.from(row).sort());
    ptr[i + 1] = ptr[i] + row.length;
  }
  const col = new Int32Array(ptr[n]);
  cols.forEach((c, i) => col.set(c, ptr[i]));
  return { n, ptr, col, a: new Float64Array(9 * ptr[n]) };
}
const find = (K: Blocks, i: number, j: number): number => {
  let [l, h] = [K.ptr[i], K.ptr[i + 1] - 1];
  while (l < h) {
    const c = (l + h) >> 1;
    if (K.col[c] < j) l = c + 1;
    else h = c;
  }
  return l;
};

const lame = ({ E, nu }: Mat): [number, number] => [(E * nu) / ((1 + nu) * (1 - 2 * nu)), E / (2 * (1 + nu))];

export function stiffness(m: TetMesh, mat: Mat): Blocks {
  const K = pattern(m);
  const [la, mu] = lame(mat);
  const E = m.el.length / 10;
  const g = new Float64Array(30);
  const ke = new Float64Array(900);
  for (let e = 0; e < E; e++) {
    if (!(e % 4096)) tick("matrix", (0.8 * e) / E);
    ke.fill(0);
    for (const sh of SH) {
      const det = grad(m.x, m.el, e, sh.d, g);
      if (!(det > 0)) throw new SolveError("mesh");
      const w = det / 24;
      for (let i = 0; i < 10; i++)
        for (let j = 0; j < 10; j++) {
          const [ix, iy, iz, jx, jy, jz] = [g[3 * i], g[3 * i + 1], g[3 * i + 2], g[3 * j], g[3 * j + 1], g[3 * j + 2]];
          const t = mu * (ix * jx + iy * jy + iz * jz);
          const o = 9 * (10 * i + j);
          ke[o] += w * ((la + mu) * ix * jx + t);
          ke[o + 1] += w * (la * ix * jy + mu * iy * jx);
          ke[o + 2] += w * (la * ix * jz + mu * iz * jx);
          ke[o + 3] += w * (la * iy * jx + mu * ix * jy);
          ke[o + 4] += w * ((la + mu) * iy * jy + t);
          ke[o + 5] += w * (la * iy * jz + mu * iz * jy);
          ke[o + 6] += w * (la * iz * jx + mu * ix * jz);
          ke[o + 7] += w * (la * iz * jy + mu * iy * jz);
          ke[o + 8] += w * ((la + mu) * iz * jz + t);
        }
    }
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 10; j++) {
        const o = 9 * find(K, m.el[10 * e + i], m.el[10 * e + j]);
        for (let q = 0; q < 9; q++) K.a[o + q] += ke[9 * (10 * i + j) + q];
      }
  }
  return K;
}

export function mul(K: Blocks, x: Float64Array, y: Float64Array): void {
  const { ptr, col, a } = K;
  for (let i = 0; i < K.n; i++) {
    let [p, q, r] = [0, 0, 0];
    for (let k = ptr[i], o = 9 * k; k < ptr[i + 1]; k++, o += 9) {
      const j = 3 * col[k];
      const [u, v, w] = [x[j], x[j + 1], x[j + 2]];
      p += a[o] * u + a[o + 1] * v + a[o + 2] * w;
      q += a[o + 3] * u + a[o + 4] * v + a[o + 5] * w;
      r += a[o + 6] * u + a[o + 7] * v + a[o + 8] * w;
    }
    y[3 * i] = p;
    y[3 * i + 1] = q;
    y[3 * i + 2] = r;
  }
}

/** směry, ve kterých uzel nic nedrží: průmět 3 × 3 (null = volný uzel) */
export type Hold = (Float64Array | null)[];

export function holds(m: TetMesh, sup: readonly Support[]): Hold {
  const n = m.x.length / 3;
  const h: Hold = Array.from({ length: n }, () => null);
  const zero = new Float64Array(9);
  for (const s of sup) {
    const F = new Set(s.faces);
    const N = new Map<number, V3>();
    for (let i = 0; i < m.bf.length; i++) {
      if (!F.has(m.bf[i]) || !inPart(m, i, s.box)) continue;
      const v = triNormal(m, i);
      for (let k = 0; k < 6; k++) {
        const p = m.bt[6 * i + k];
        const o = N.get(p);
        if (o) for (let q = 0; q < 3; q++) o[q] += v[q];
        else N.set(p, [v[0], v[1], v[2]]);
      }
    }
    for (const [p, v] of N) {
      if (!s.slide) {
        h[p] = zero;
        continue;
      }
      const P = h[p] ?? Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
      // jen část normály, která ještě není držená jinou plochou
      const w = [0, 1, 2].map((i) => P[3 * i] * v[0] + P[3 * i + 1] * v[1] + P[3 * i + 2] * v[2]);
      const l = Math.hypot(w[0], w[1], w[2]);
      if (l < 0.02 * Math.hypot(v[0], v[1], v[2])) continue;
      h[p] = P.map((x, i) => x - (w[Math.floor(i / 3)] * w[i % 3]) / (l * l));
    }
  }
  return h;
}

/** vektor plochy vnějšího trojúhelníku ×2 (podle rohů) */
function triNormal(m: TetMesh, i: number): V3 {
  const [a, b, c] = [3 * m.bt[6 * i], 3 * m.bt[6 * i + 1], 3 * m.bt[6 * i + 2]];
  const x = m.x;
  const u = [x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]];
  const w = [x[c] - x[a], x[c + 1] - x[a + 1], x[c + 2] - x[a + 2]];
  return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
}

/** body trojúhelníku přesné pro 4. stupeň – tlak na oblou plochu */
export const TRI: [number, number, number][] = (() => {
  const [a, b, wa, wb] = [0.445948490915965, 0.091576213509771, 0.223381589678011, 0.109951743655322];
  return [[a, a, wa], [1 - 2 * a, a, wa], [a, 1 - 2 * a, wa], [b, b, wb], [1 - 2 * b, b, wb], [b, 1 - 2 * b, wb]];
})();

const solve3 = (A: number[][], b: ArrayLike<number>): number[] => {
  const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(A);
  return [0, 1, 2].map((k) => det(A.map((r, i) => r.map((v, j) => (j === k ? b[i] : v)))) / D);
};

/** tlak v místě povrchu podle nejbližšího trojúhelníku téže plochy; sražená hrana (face < 0) bere nejbližší plochu do 4 velikostí prvku */
function skinAt(s: NonNullable<Loads["skin"]>): (p: number[], face: number, h: number) => number {
  const n = s.p.length;
  const lo = [Infinity, Infinity, Infinity];
  const hi = lo.map((v) => -v);
  for (let i = 0; i < 3 * n; i++) {
    lo[i % 3] = Math.min(lo[i % 3], s.x[i]);
    hi[i % 3] = Math.max(hi[i % 3], s.x[i]);
  }
  const size = hi.map((v, k) => Math.max(1e-6, v - lo[k]));
  const c = Math.max(Math.sqrt((size[0] * size[1] + size[1] * size[2] + size[0] * size[2]) / Math.max(1, n)) * 1.5, Math.max(...size) / 400);
  const d = size.map((v) => Math.floor(v / c) + 1);
  const box = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const k = [0, 1, 2].map((j) => Math.floor((s.x[3 * i + j] - lo[j]) / c));
    const id = k[0] + d[0] * (k[1] + d[1] * k[2]);
    const b = box.get(id);
    if (b) b.push(i);
    else box.set(id, [i]);
  }
  const top = Math.max(...d);
  return (p, face, h) => {
    const far = 4 * h;
    const k = p.map((v, j) => Math.max(0, Math.min(d[j] - 1, Math.floor((v - lo[j]) / c))));
    let [best, out, near] = [Infinity, 0, 0];
    for (let r = 0; r <= top && best > ((r - 1) * c) ** 2; r++) {
      if (face < 0 && (r - 1) * c > far) break;
      for (let a = Math.max(0, k[0] - r); a <= Math.min(d[0] - 1, k[0] + r); a++)
        for (let b = Math.max(0, k[1] - r); b <= Math.min(d[1] - 1, k[1] + r); b++) {
          const rim = Math.abs(a - k[0]) === r || Math.abs(b - k[1]) === r;
          for (let e = Math.max(0, k[2] - r); e <= Math.min(d[2] - 1, k[2] + r); e++) {
            if (!rim && Math.abs(e - k[2]) !== r) continue;
            for (const i of box.get(a + d[0] * (b + d[1] * e)) ?? []) {
              if (face >= 0 && s.f[i] !== face) continue;
              const q = (s.x[3 * i] - p[0]) ** 2 + (s.x[3 * i + 1] - p[1]) ** 2 + (s.x[3 * i + 2] - p[2]) ** 2;
              if (q < best) [best, out, near] = [q, s.p[i], i];
            }
          }
        }
    }
    return best > (face < 0 ? far : 1.5 * s.r[near] + 0.25 * h) ** 2 ? 0 : out;
  };
}

/** síly v uzlech od zatížení */
export function loadVector(m: TetMesh, mat: Mat, l: Loads): Float64Array {
  const f = new Float64Array(m.x.length);
  const x = m.x;
  const surf = (q: number[] | { faces: number[]; box?: Box }, put: (n: number[], N: V3, w: number, ids: number[], face: number) => void) => {
    const { faces, box } = Array.isArray(q) ? { faces: q, box: undefined } : q;
    const F = new Set(faces);
    let hit = false;
    for (let i = 0; i < m.bf.length; i++) {
      if (!F.has(m.bf[i]) || !inPart(m, i, box)) continue;
      hit = true;
      const ids = [0, 1, 2, 3, 4, 5].map((k) => m.bt[6 * i + k]);
      for (const [s, t, w] of TRI) {
        const r = 1 - s - t;
        const n = [r * (2 * r - 1), s * (2 * s - 1), t * (2 * t - 1), 4 * r * s, 4 * s * t, 4 * t * r];
        const ds = [1 - 4 * r, 4 * s - 1, 0, 4 * (r - s), 4 * t, -4 * t];
        const dt = [1 - 4 * r, 0, 4 * t - 1, -4 * s, 4 * s, 4 * (r - t)];
        const [u, v] = [[0, 0, 0], [0, 0, 0]];
        ids.forEach((p, k) => {
          for (let q = 0; q < 3; q++) {
            u[q] += ds[k] * x[3 * p + q];
            v[q] += dt[k] * x[3 * p + q];
          }
        });
        put(n, [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], w / 2, ids, m.bf[i]);
      }
    }
    if (!hit) throw new SolveError("face");
  };
  for (const p of l.pressure ?? []) surf(p, (n, N, w, ids) => ids.forEach((q, k) => [0, 1, 2].forEach((i) => (f[3 * q + i] -= p.p * N[i] * n[k] * w))));
  if (l.skin) {
    const near = skinAt(l.skin);
    const own = new Set(Array.from(l.skin.f));
    const all = new Set(Array.from(m.bf, (b) => b).filter((b) => b < 0 || own.has(b)));
    // sražená hrana mezi smáčenou a suchou plochou se nezatíží, stejně jako u zadaného tlaku
    const dry = new Uint8Array(x.length / 3);
    for (let i = 0; i < m.bf.length; i++) if (m.bf[i] >= 0 && !own.has(m.bf[i])) for (let k = 0; k < 3; k++) dry[m.bt[6 * i + k]] = 1;
    surf([...all], (n, N, w, ids, face) => {
      if (face < 0 && (dry[ids[0]] || dry[ids[1]] || dry[ids[2]])) return;
      const at = [0, 1, 2].map((i) => ids.reduce((a, q, k) => a + n[k] * x[3 * q + i], 0));
      const p = near(at, face, m.h);
      ids.forEach((q, k) => [0, 1, 2].forEach((i) => (f[3 * q + i] -= p * N[i] * n[k] * w)));
    });
  }
  const moments = [...(l.moment ?? [])];
  for (const p of l.force ?? []) {
    let area = 0;
    const c = [0, 0, 0];
    surf(p, (n, N, w, ids) => {
      const dA = Math.hypot(...N) * w;
      area += dA;
      for (let i = 0; i < 3; i++) c[i] += ids.reduce((a, q, k) => a + n[k] * x[3 * q + i], 0) * dA;
    });
    surf(p, (n, N, w, ids) => ids.forEach((q, k) => [0, 1, 2].forEach((i) => (f[3 * q + i] += (p.f[i] / area) * Math.hypot(...N) * n[k] * w))));
    if (!p.at) continue;
    // síť u tenkých stěn srazí hrany zatížené plochy a těžiště se posune; výslednice má projít skutečným těžištěm plochy
    const d = p.at.map((v, i) => v - c[i] / area);
    if (Math.hypot(...d) > 1e-4 * Math.sqrt(area)) moments.push({ faces: p.faces, box: p.box, m: [d[1] * p.f[2] - d[2] * p.f[1], d[2] * p.f[0] - d[0] * p.f[2], d[0] * p.f[1] - d[1] * p.f[0]] });
  }
  for (const p of moments) {
    // napětí t = a × (x − c); a z momentu setrvačnosti ploch, aby ∫ (x − c) × t dA = M a výsledná síla byla nulová
    const c = [0, 0, 0];
    let area = 0;
    const at = (n: number[], ids: number[]) => [0, 1, 2].map((i) => ids.reduce((a, q, k) => a + n[k] * x[3 * q + i], 0));
    surf(p, (n, N, w, ids) => {
      const dA = Math.hypot(...N) * w;
      area += dA;
      at(n, ids).forEach((v, i) => (c[i] += v * dA));
    });
    const I = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    surf(p, (n, N, w, ids) => {
      const dA = Math.hypot(...N) * w;
      const r = at(n, ids).map((v, i) => v - c[i] / area);
      const q = r[0] ** 2 + r[1] ** 2 + r[2] ** 2;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) I[i][j] += ((i === j ? q : 0) - r[i] * r[j]) * dA;
    });
    const a = solve3(I, p.m);
    surf(p, (n, N, w, ids) => {
      const dA = Math.hypot(...N) * w;
      const r = at(n, ids).map((v, i) => v - c[i] / area);
      const t = [a[1] * r[2] - a[2] * r[1], a[2] * r[0] - a[0] * r[2], a[0] * r[1] - a[1] * r[0]];
      ids.forEach((q, k) => [0, 1, 2].forEach((i) => (f[3 * q + i] += t[i] * n[k] * dA)));
    });
  }
  if (l.pull?.length && l.spin) {
    const { p, d } = l.spin;
    const len = Math.hypot(...d);
    /** jednotkový směr od osy v bodě plochy */
    const away = (n: number[], ids: number[]): number[] => {
      const r = [0, 1, 2].map((i) => ids.reduce((a, q, k) => a + n[k] * x[3 * q + i], 0) - p[i]);
      const a = (r[0] * d[0] + r[1] * d[1] + r[2] * d[2]) / (len * len);
      const e = r.map((v, i) => v - a * d[i]);
      const s = Math.hypot(...e) || 1;
      return e.map((v) => v / s);
    };
    for (const q of l.pull) {
      let [area, bear] = [0, 0];
      surf(q.faces, (n, N, w, ids) => {
        const e = away(n, ids);
        area += Math.hypot(...N) * w;
        bear += Math.max(0, -(N[0] * e[0] + N[1] * e[1] + N[2] * e[2])) * w;
      });
      const shoulder = bear > 0.05 * area;
      surf(q.faces, (n, N, w, ids) => {
        const e = away(n, ids);
        const on = N[0] * e[0] + N[1] * e[1] + N[2] * e[2] < 0;
        if (shoulder && !on) return;
        const t = shoulder ? N.map((v) => (-v * q.f) / bear) : e.map((v) => (v * q.f * Math.hypot(...N)) / area);
        ids.forEach((i, k) => [0, 1, 2].forEach((c) => (f[3 * i + c] += t[c] * n[k] * w)));
      });
    }
  }
  // hustota v t/mm³, zrychlení v mm/s² → síla v N
  const rho = mat.rho * 1e-12;
  if (l.accel || l.spin || l.dT || l.temp) {
    const g = new Float64Array(30);
    const [la, mu] = lame(mat);
    const ex = (3 * la + 2 * mu) * (mat.alpha ?? 0);
    const axis = l.spin ? l.spin.d.map((c) => c / Math.hypot(...l.spin!.d)) : null;
    for (let e = 0; e < m.el.length / 10; e++)
      SH.forEach((sh, gp) => {
        const w = grad(x, m.el, e, sh.d, g) / 24;
        const th = ex * heatAt(m, e, gp, l);
        const b = [0, 0, 0];
        if (l.accel) for (let k = 0; k < 3; k++) b[k] += l.accel[k] * 1000;
        if (l.spin && axis) {
          const q = [0, 0, 0];
          for (let i = 0; i < 10; i++) for (let k = 0; k < 3; k++) q[k] += sh.n[i] * x[3 * m.el[10 * e + i] + k];
          for (let k = 0; k < 3; k++) q[k] -= l.spin.p[k];
          const a = q[0] * axis[0] + q[1] * axis[1] + q[2] * axis[2];
          for (let k = 0; k < 3; k++) b[k] += l.spin.w ** 2 * (q[k] - a * axis[k]);
        }
        for (let i = 0; i < 10; i++) for (let k = 0; k < 3; k++) f[3 * m.el[10 * e + i] + k] += w * (rho * b[k] * sh.n[i] + th * g[3 * i + k]);
      });
  }
  return f;
}

/** ohřátí v Gaussově bodě prvku */
const heatAt = (m: TetMesh, e: number, gp: number, l: Pick<Loads, "dT" | "temp">): number => (l.dT ?? 0) + (l.temp ? GAUSS[gp].reduce((a, L, k) => a + L * l.temp![m.el[10 * e + k]], 0) : 0);

/** držení volného dílu ve třech bodech (3-2-1): nedá se posunout ani otočit a roztažnosti nic nebrání */
export function freeHold(m: TetMesh): Hold {
  const n = m.x.length / 3;
  const P = (i: number): V3 => [m.x[3 * i], m.x[3 * i + 1], m.x[3 * i + 2]];
  const far = (d: (p: V3) => number) => {
    let [v, at] = [-1, 0];
    for (let i = 0; i < m.corners; i++) {
      const x = d(P(i));
      if (x > v) [v, at] = [x, i];
    }
    return at;
  };
  const sub = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const cross = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const unit = (p: V3): V3 => p.map((c) => c / Math.hypot(...p)) as V3;
  const A = far((p) => Math.hypot(...sub(p, P(0))));
  const B = far((p) => Math.hypot(...sub(p, P(A))));
  const d = unit(sub(P(B), P(A)));
  const C = far((p) => Math.hypot(...cross(sub(p, P(A)), d)));
  const nn = unit(cross(d, sub(P(C), P(A))));
  const h: Hold = Array.from({ length: n }, () => null);
  h[A] = new Float64Array(9);
  h[B] = Float64Array.from({ length: 9 }, (_, k) => d[Math.floor(k / 3)] * d[k % 3]);
  h[C] = Float64Array.from({ length: 9 }, (_, k) => (k % 4 ? 0 : 1) - nn[Math.floor(k / 3)] * nn[k % 3]);
  return h;
}

/** Choleského rozklad husté souměrné matice (řádky pod úhlopříčkou); singulární směr se vynechá */
function cholesky(A: Float64Array, n: number): void {
  let top = 0;
  for (let i = 0; i < n; i++) top = Math.max(top, A[i * n + i]);
  for (let j = 0; j < n; j++) {
    const J = j * n;
    for (let i = j; i < n; i++) {
      const I = i * n;
      let s = A[I + j];
      for (let k = 0; k < j; k++) s -= A[I + k] * A[J + k];
      if (i === j) A[J + j] = s > 1e-11 * top ? Math.sqrt(s) : 0;
      else A[I + j] = A[J + j] ? s / A[J + j] : 0;
    }
  }
}

/** předpodmínění: Gauss–Seidel tam, hrubá soustava, Gauss–Seidel zpět */
export class Precond {
  private inv: Float64Array;
  private agg: Int32Array;
  private nc: number;
  private L: Float64Array;
  /** poloha uzlu vůči středu kousku */
  private r: Float64Array;
  private y: Float64Array;
  private z: Float64Array;
  constructor(readonly K: Blocks, x: Float64Array, readonly hold: Hold) {
    const n = K.n;
    this.y = new Float64Array(3 * n);
    this.z = new Float64Array(3 * n);
    this.inv = new Float64Array(9 * n);
    for (let i = 0; i < n; i++) {
      const o = 9 * find(K, i, i);
      const a = K.a.subarray(o, o + 9);
      const c = [a[4] * a[8] - a[5] * a[7], a[2] * a[7] - a[1] * a[8], a[1] * a[5] - a[2] * a[4], a[5] * a[6] - a[3] * a[8], a[0] * a[8] - a[2] * a[6], a[2] * a[3] - a[0] * a[5], a[3] * a[7] - a[4] * a[6], a[1] * a[6] - a[0] * a[7], a[0] * a[4] - a[1] * a[3]];
      const d = a[0] * c[0] + a[1] * c[3] + a[2] * c[6];
      for (let k = 0; k < 9; k++) this.inv[9 * i + k] = c[k] / d;
    }
    // kousky sítě: krychle prostoru, nejvýš 220 (velká síť 400)
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < x.length; i++) {
      lo[i % 3] = Math.min(lo[i % 3], x[i]);
      hi[i % 3] = Math.max(hi[i % 3], x[i]);
    }
    const target = Math.max(1, Math.min(n > 40_000 ? 400 : 220, Math.floor(n / 30)));
    // začíná se od drobných krychlí a zvětšují se, až se do počtu vejdou (dřív od 60 krychlí na celý kvádr – dutý díl jich
    // obsadil zlomek a řešení mělo dvakrát víc kroků)
    let h = Math.cbrt(((hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2])) / (8 * target));
    this.agg = new Int32Array(n);
    let ids = new Map<number, number>();
    for (;;) {
      ids = new Map();
      for (let i = 0; i < n; i++) {
        const k = [0, 1, 2].reduce((q, c) => q * 4096 + Math.floor((x[3 * i + c] - lo[c]) / h), 0);
        let id = ids.get(k);
        if (id === undefined) ids.set(k, (id = ids.size));
        this.agg[i] = id;
      }
      if (ids.size <= target) break;
      h *= 1.12;
    }
    this.nc = ids.size;
    const c = new Float64Array(3 * this.nc);
    const cnt = new Float64Array(this.nc);
    for (let i = 0; i < n; i++) {
      cnt[this.agg[i]]++;
      for (let k = 0; k < 3; k++) c[3 * this.agg[i] + k] += x[3 * i + k];
    }
    this.r = new Float64Array(3 * n);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) this.r[3 * i + k] = (x[3 * i + k] - c[3 * this.agg[i] + k] / cnt[this.agg[i]]) / h;
    // hrubá matice Bᵀ K B
    const N = 6 * this.nc;
    this.L = new Float64Array(N * N);
    const B = (i: number): number[][] => {
      const [a, b, d] = [this.r[3 * i], this.r[3 * i + 1], this.r[3 * i + 2]];
      const R = [[1, 0, 0, 0, d, -b], [0, 1, 0, -d, 0, a], [0, 0, 1, b, -a, 0]];
      const P = hold[i];
      return P ? [0, 1, 2].map((q) => [0, 1, 2, 3, 4, 5].map((k) => P[3 * q] * R[0][k] + P[3 * q + 1] * R[1][k] + P[3 * q + 2] * R[2][k])) : R;
    };
    const Bs = Array.from({ length: n }, (_, i) => B(i));
    for (let i = 0; i < n; i++) {
      const I = 6 * this.agg[i];
      const Bi = Bs[i];
      for (let k = K.ptr[i]; k < K.ptr[i + 1]; k++) {
        const J = 6 * this.agg[K.col[k]];
        if (J > I) continue;
        const Bj = Bs[K.col[k]];
        const o = 9 * k;
        for (let q = 0; q < 6; q++) {
          const v = [0, 1, 2].map((s) => K.a[o + 3 * s] * Bj[0][q] + K.a[o + 3 * s + 1] * Bj[1][q] + K.a[o + 3 * s + 2] * Bj[2][q]);
          for (let p = 0; p < 6; p++) this.L[(I + p) * N + J + q] += Bi[0][p] * v[0] + Bi[1][p] * v[1] + Bi[2][p] * v[2];
        }
      }
    }
    cholesky(this.L, N);
  }
  /** jeden průchod: řeší (D + L) nebo (D + U) po uzlech; `z` se upravuje na místě */
  private sweep(b: Float64Array, z: Float64Array, back: boolean): void {
    const { ptr, col, a, n } = this.K;
    for (let s = 0; s < n; s++) {
      const i = back ? n - 1 - s : s;
      let [p, q, r] = [b[3 * i], b[3 * i + 1], b[3 * i + 2]];
      for (let k = ptr[i], o = 9 * k; k < ptr[i + 1]; k++, o += 9) {
        // dopředu se začíná od nuly: uzly od `i` dál ještě nic nepřidají (sloupce jdou vzestupně)
        if (!back && col[k] >= i) break;
        const j = 3 * col[k];
        const u = z[j];
        const v = z[j + 1];
        const w = z[j + 2];
        p -= a[o] * u + a[o + 1] * v + a[o + 2] * w;
        q -= a[o + 3] * u + a[o + 4] * v + a[o + 5] * w;
        r -= a[o + 6] * u + a[o + 7] * v + a[o + 8] * w;
      }
      const I = 9 * i;
      const V = this.inv;
      const P = this.hold[i];
      if (P) [p, q, r] = [P[0] * p + P[1] * q + P[2] * r, P[3] * p + P[4] * q + P[5] * r, P[6] * p + P[7] * q + P[8] * r];
      let [u, v, w] = [V[I] * p + V[I + 1] * q + V[I + 2] * r, V[I + 3] * p + V[I + 4] * q + V[I + 5] * r, V[I + 6] * p + V[I + 7] * q + V[I + 8] * r];
      if (P) [u, v, w] = [P[0] * u + P[1] * v + P[2] * w, P[3] * u + P[4] * v + P[5] * w, P[6] * u + P[7] * v + P[8] * w];
      z[3 * i] += u;
      z[3 * i + 1] += v;
      z[3 * i + 2] += w;
    }
  }
  /** y = b − K z po průchodu dopředu: volný uzel má řádek po úhlopříčku splněný, zbývá jen část za ní (polovina práce) */
  private rest(b: Float64Array, z: Float64Array, y: Float64Array): void {
    const { ptr, col, a, n } = this.K;
    for (let i = 0; i < n; i++) {
      const held = !!this.hold[i];
      let p = held ? b[3 * i] : 0;
      let q = held ? b[3 * i + 1] : 0;
      let r = held ? b[3 * i + 2] : 0;
      const from = ptr[i];
      for (let k = ptr[i + 1] - 1, o = 9 * k; k >= from; k--, o -= 9) {
        if (!held && col[k] <= i) break;
        const j = 3 * col[k];
        const u = z[j];
        const v = z[j + 1];
        const w = z[j + 2];
        p -= a[o] * u + a[o + 1] * v + a[o + 2] * w;
        q -= a[o + 3] * u + a[o + 4] * v + a[o + 5] * w;
        r -= a[o + 6] * u + a[o + 7] * v + a[o + 8] * w;
      }
      y[3 * i] = p;
      y[3 * i + 1] = q;
      y[3 * i + 2] = r;
    }
  }
  apply(b: Float64Array, z: Float64Array): void {
    const { y, r, agg, L, K } = this;
    z.fill(0);
    this.sweep(b, z, false);
    this.rest(b, z, y);
    const N = 6 * this.nc;
    const c = new Float64Array(N);
    const t = [0, 0, 0];
    for (let i = 0; i < K.n; i++) {
      for (let k = 0; k < 3; k++) t[k] = y[3 * i + k];
      this.project(i, t);
      const I = 6 * agg[i];
      const [x0, x1, x2] = [r[3 * i], r[3 * i + 1], r[3 * i + 2]];
      c[I] += t[0];
      c[I + 1] += t[1];
      c[I + 2] += t[2];
      c[I + 3] += x1 * t[2] - x2 * t[1];
      c[I + 4] += x2 * t[0] - x0 * t[2];
      c[I + 5] += x0 * t[1] - x1 * t[0];
    }
    for (let i = 0; i < N; i++) {
      let s = c[i];
      for (let k = 0; k < i; k++) s -= L[i * N + k] * c[k];
      c[i] = L[i * N + i] ? s / L[i * N + i] : 0;
    }
    for (let i = N - 1; i >= 0; i--) {
      c[i] = L[i * N + i] ? c[i] / L[i * N + i] : 0;
      for (let k = 0; k < i; k++) c[k] -= L[i * N + k] * c[i];
    }
    for (let i = 0; i < K.n; i++) {
      const I = 6 * agg[i];
      const [x0, x1, x2] = [r[3 * i], r[3 * i + 1], r[3 * i + 2]];
      t[0] = c[I] + c[I + 4] * x2 - c[I + 5] * x1;
      t[1] = c[I + 1] + c[I + 5] * x0 - c[I + 3] * x2;
      t[2] = c[I + 2] + c[I + 3] * x1 - c[I + 4] * x0;
      this.project(i, t);
      for (let k = 0; k < 3; k++) z[3 * i + k] += t[k];
    }
    this.sweep(b, z, true);
  }
  private project(i: number, t: number[]): void {
    const P = this.hold[i];
    if (!P) return;
    const [a, b, c] = t;
    for (let k = 0; k < 3; k++) t[k] = P[3 * k] * a + P[3 * k + 1] * b + P[3 * k + 2] * c;
  }
}

/** kolik pohybů tuhého dílu (posun, natočení) podpory nezachytí – 0 = díl drží */
export function looseWays(x: ArrayLike<number>, hold: Hold): number {
  const n = hold.length;
  const c = [0, 0, 0];
  for (let i = 0; i < 3 * n; i++) c[i % 3] += x[i] / n;
  let size = 0;
  for (let i = 0; i < 3 * n; i++) size = Math.max(size, Math.abs(x[i] - c[i % 3]));
  // Σ Rᵀ (I − P) R: co z pohybu tuhého dílu podpory drží
  const A = new Float64Array(36);
  hold.forEach((P, i) => {
    if (!P) return;
    const [a, b, d] = [0, 1, 2].map((k) => (x[3 * i + k] - c[k]) / size);
    const R = [[1, 0, 0, 0, d, -b], [0, 1, 0, -d, 0, a], [0, 0, 1, b, -a, 0]];
    for (let q = 0; q < 6; q++) {
      const v = [0, 1, 2].map((k) => R[k][q] - P[3 * k] * R[0][q] - P[3 * k + 1] * R[1][q] - P[3 * k + 2] * R[2][q]);
      for (let p = 0; p < 6; p++) A[6 * p + q] += R[0][p] * v[0] + R[1][p] * v[1] + R[2][p] * v[2];
    }
  });
  // hodnost Gaussovou eliminací s výběrem prvku na úhlopříčce
  const big = Math.max(...[0, 1, 2, 3, 4, 5].map((k) => A[7 * k]));
  if (!(big > 0)) return 6;
  const left = new Set([0, 1, 2, 3, 4, 5]);
  while (left.size) {
    const k = [...left].reduce((m, q) => (A[7 * q] > A[7 * m] ? q : m));
    if (A[7 * k] < 1e-7 * big) break;
    left.delete(k);
    for (const i of left) {
      const r = A[6 * i + k] / A[7 * k];
      for (const j of left) A[6 * i + j] -= r * A[6 * k + j];
    }
  }
  return left.size;
}

export const project = (h: Hold, v: Float64Array): void => {
  for (let i = 0; i < h.length; i++) {
    const P = h[i];
    if (!P) continue;
    const [a, b, c] = [v[3 * i], v[3 * i + 1], v[3 * i + 2]];
    for (let k = 0; k < 3; k++) v[3 * i + k] = P[3 * k] * a + P[3 * k + 1] * b + P[3 * k + 2] * c;
  }
};
export const dot = (a: Float64Array, b: Float64Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/** K u = f v podprostoru, který podpory dovolí */
export function cg(K: Blocks, M: Precond, f: Float64Array, tol = 1e-9, max = 4000): { u: Float64Array; steps: number } {
  const N = f.length;
  const u = new Float64Array(N);
  const r = f.slice();
  project(M.hold, r);
  const norm = Math.sqrt(dot(r, r));
  if (!norm) return { u, steps: 0 };
  const [z, q] = [new Float64Array(N), new Float64Array(N)];
  M.apply(r, z);
  const p = z.slice();
  let rz = dot(r, z);
  // zbytek rovnice klesá zhruba stejným násobkem na krok → hotový podíl je v logaritmu
  const goal = -Math.log(tol);
  for (let k = 1; k <= max; k++) {
    mul(K, p, q);
    project(M.hold, q);
    const pq = dot(p, q);
    if (!(pq > 0)) throw new SolveError("loose");
    const a = rz / pq;
    for (let i = 0; i < N; i++) {
      u[i] += a * p[i];
      r[i] -= a * q[i];
    }
    const left = Math.sqrt(dot(r, r)) / norm;
    if (left < tol) return { u, steps: k };
    tick("solve", -Math.log(left) / goal);
    M.apply(r, z);
    const n = dot(r, z);
    const b = n / rz;
    rz = n;
    for (let i = 0; i < N; i++) p[i] = z[i] + b * p[i];
  }
  throw new SolveError("slow");
}

/** hodnoty ve 4 Gaussových bodech → rohy prvku (lineárně) */
const EX = (() => {
  // inverze matice [ga, gb, gb, gb; …]
  const [d, o] = [(ga + 2 * gb) / ((ga - gb) * (ga + 3 * gb)), -gb / ((ga - gb) * (ga + 3 * gb))];
  return [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (i === j ? d : o)));
})();

export const mises = (s: ArrayLike<number>, o = 0): number =>
  Math.sqrt(0.5 * ((s[o] - s[o + 1]) ** 2 + (s[o + 1] - s[o + 2]) ** 2 + (s[o + 2] - s[o]) ** 2) + 3 * (s[o + 3] ** 2 + s[o + 4] ** 2 + s[o + 5] ** 2));

/** napětí v uzlech (průměr sousedních prvků podle objemu) a odhad chyby sítě */
export function stresses(m: TetMesh, mat: Mat, u: Float64Array, heat: Pick<Loads, "dT" | "temp"> = {}): { s: Float64Array; vm: Float64Array; error: number } {
  const n = m.x.length / 3;
  const E = m.el.length / 10;
  const [la, mu] = lame(mat);
  const ex = (3 * la + 2 * mu) * (mat.alpha ?? 0);
  const s = new Float64Array(6 * n);
  const wt = new Float64Array(n);
  const raw = new Float64Array(24 * E);
  const vol = new Float64Array(E);
  const g = new Float64Array(30);
  for (let e = 0; e < E; e++) {
    SH.forEach((sh, q) => {
      vol[e] += grad(m.x, m.el, e, sh.d, g) / 24;
      const d = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let i = 0; i < 10; i++) for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) d[3 * k + j] += u[3 * m.el[10 * e + i] + k] * g[3 * i + j];
      const tr = la * (d[0] + d[4] + d[8]) - ex * heatAt(m, e, q, heat);
      raw.set([tr + 2 * mu * d[0], tr + 2 * mu * d[4], tr + 2 * mu * d[8], mu * (d[1] + d[3]), mu * (d[5] + d[7]), mu * (d[2] + d[6])], 24 * e + 6 * q);
    });
    for (let k = 0; k < 4; k++) {
      const p = m.el[10 * e + k];
      wt[p] += vol[e];
      for (let c = 0; c < 6; c++) s[6 * p + c] += vol[e] * EX[k].reduce((a, x, q) => a + x * raw[24 * e + 6 * q + c], 0);
    }
  }
  for (let p = 0; p < m.corners; p++) if (wt[p]) for (let c = 0; c < 6; c++) s[6 * p + c] /= wt[p];
  // středy hran: průměr rohů (lineární průběh, stejně jako v prvku)
  const done = new Uint8Array(n);
  for (let e = 0; e < E; e++)
    EDGE.forEach(([a, b], k) => {
      const p = m.el[10 * e + 4 + k];
      if (done[p]) return;
      done[p] = 1;
      for (let c = 0; c < 6; c++) s[6 * p + c] = (s[6 * m.el[10 * e + a] + c] + s[6 * m.el[10 * e + b] + c]) / 2;
    });
  // energie rozdílu mezi vyhlazeným a skutečným napětím
  const en = (x: number[]) => ((1 + mat.nu) * (x[0] ** 2 + x[1] ** 2 + x[2] ** 2 + 2 * (x[3] ** 2 + x[4] ** 2 + x[5] ** 2)) - mat.nu * (x[0] + x[1] + x[2]) ** 2) / mat.E;
  let [diff, all] = [0, 0];
  for (let e = 0; e < E; e++)
    GAUSS.forEach((L, q) => {
      const r = Array.from(raw.subarray(24 * e + 6 * q, 24 * e + 6 * q + 6));
      const sm = r.map((_, c) => L.reduce((a, l, k) => a + l * s[6 * m.el[10 * e + k] + c], 0));
      diff += vol[e] * en(sm.map((x, c) => x - r[c]));
      all += vol[e] * en(sm);
    });
  return { s, vm: Float64Array.from({ length: n }, (_, p) => mises(s, 6 * p)), error: all > 0 ? Math.sqrt(diff / (all + diff)) : 0 };
}

const top = (n: number, f: (i: number) => number) => {
  let [v, at] = [-Infinity, 0];
  for (let i = 0; i < n; i++) {
    const x = f(i);
    if (x > v) [v, at] = [x, i];
  }
  return { v, at };
};

export function solveStatic(m: TetMesh, mat: Mat, sup: readonly Support[], loads: Loads, hold: Hold = holds(m, sup)): Result {
  const K = stiffness(m, mat);
  const n = K.n;
  const f = loadVector(m, mat, loads);
  if (looseWays(m.x, hold)) throw new SolveError("loose");
  const { u, steps } = cg(K, new Precond(K, m.x, hold), f);
  const r = new Float64Array(3 * n);
  mul(K, u, r);
  const reaction: V3 = [0, 0, 0];
  for (let i = 0; i < n; i++) if (hold[i]) for (let k = 0; k < 3; k++) reaction[k] += r[3 * i + k] - f[3 * i + k];
  const st = stresses(m, mat, u, loads);
  return { u, ...st, uMax: top(n, (i) => Math.hypot(u[3 * i], u[3 * i + 1], u[3 * i + 2])), vmMax: top(n, (i) => st.vm[i]), reaction, steps, held: Uint8Array.from(hold, (h) => (h ? 1 : 0)) };
}
