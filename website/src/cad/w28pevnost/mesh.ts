/**
 * MO28-08: síť čtyřstěnů uvnitř tělesa pro výpočet pevnosti. Čisté funkce bez jádra nad trojúhelníky povrchu.
 *
 * Postup (isosurface stuffing, Labelle a Shewchuk 2007): pravidelná prostorově středěná mřížka, u povrchu se uzly mřížky
 * posunou na povrch a zbylé hrany se rozříznou. Vznikají jen čtyřstěny s rozumnými úhly a výpočet nespadne na žádném tvaru.
 * Rohy a hrany tělesa se potom dotáhnou na skutečné místo. Mřížka se po osách natáhne tak, aby kraje tělesa padly na její
 * uzly, takže kvádr má síť přesnou.
 */
import { tick } from "./progress";
export type V3 = [number, number, number];
/** povrch: vrcholy, trojúhelníky (ven orientované) a číslo plochy tělesa u každého trojúhelníku */
export type Surface = { v: ArrayLike<number>; t: ArrayLike<number>; f: ArrayLike<number> };
export type TetMesh = {
  /** souřadnice uzlů (rohy a za nimi středy hran) */
  x: Float64Array;
  /** 10 uzlů prvku: 4 rohy, středy hran 01 12 02 03 13 23 */
  el: Uint32Array;
  corners: number;
  /** vnější trojúhelníky: 6 uzlů (rohy, středy hran 01 12 20) a číslo plochy tělesa */
  bt: Uint32Array;
  bf: Int32Array;
  /** velikost prvku [mm] */
  h: number;
  volume: number;
};

const EDGE10 = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]] as const;

/* ───────────────────────── povrch: nejbližší bod, uvnitř / vně ───────────────────────── */

/** trojúhelníky povrchu v krychličkách – rychlý nejbližší bod do vzdálenosti `cell` */
class Near {
  private map = new Map<number, number[]>();
  private readonly n: V3;
  constructor(readonly s: Surface, readonly lo: V3, hi: V3, readonly cell: number) {
    this.n = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - lo[k]) / cell) + 4)) as V3;
    const p = s.v;
    for (let i = 0; i < s.t.length; i += 3) {
      const a: number[] = [];
      const b: number[] = [];
      for (let k = 0; k < 3; k++) {
        const c = [p[3 * s.t[i] + k], p[3 * s.t[i + 1] + k], p[3 * s.t[i + 2] + k]];
        a.push(this.ix(Math.min(...c), k));
        b.push(this.ix(Math.max(...c), k));
      }
      // velký trojúhelník jde jen do krychliček, kterými opravdu prochází (vzdálenost středu od roviny)
      const A = [0, 1, 2].map((k) => p[3 * s.t[i] + k]);
      const u = [0, 1, 2].map((k) => p[3 * s.t[i + 1] + k] - A[k]);
      const w = [0, 1, 2].map((k) => p[3 * s.t[i + 2] + k] - A[k]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      for (let z = a[2]; z <= b[2]; z++)
        for (let y = a[1]; y <= b[1]; y++)
          for (let x = a[0]; x <= b[0]; x++) {
            const d = [x, y, z].reduce((q, c, k) => q + (lo[k] + (c - 1.5) * cell - A[k]) * n[k], 0) / l;
            if (Math.abs(d) > 0.87 * cell) continue;
            const key = x + this.n[0] * (y + this.n[1] * z);
            const e = this.map.get(key);
            if (e) e.push(i / 3);
            else this.map.set(key, [i / 3]);
          }
    }
  }
  private ix(c: number, k: number) {
    return Math.min(this.n[k] - 1, Math.max(0, Math.floor((c - this.lo[k]) / this.cell) + 2));
  }
  /** nejbližší bod povrchu (`q`), vzdálenost a trojúhelník; null = dál než velikost krychličky */
  find(x: number, y: number, z: number, only?: (t: number) => boolean): { q: V3; d: number; t: number } | null {
    const c = [this.ix(x, 0), this.ix(y, 1), this.ix(z, 2)];
    let best = Infinity;
    let at = -1;
    const q: V3 = [0, 0, 0];
    for (let k = Math.max(0, c[2] - 1); k <= Math.min(this.n[2] - 1, c[2] + 1); k++)
      for (let j = Math.max(0, c[1] - 1); j <= Math.min(this.n[1] - 1, c[1] + 1); j++)
        for (let i = Math.max(0, c[0] - 1); i <= Math.min(this.n[0] - 1, c[0] + 1); i++) {
          const e = this.map.get(i + this.n[0] * (j + this.n[1] * k));
          if (!e) continue;
          for (const t of e) {
            if (only && !only(t)) continue;
            const r = closest(this.s, t, x, y, z);
            const d = (r[0] - x) ** 2 + (r[1] - y) ** 2 + (r[2] - z) ** 2;
            if (d < best) {
              best = d;
              at = t;
              q[0] = r[0];
              q[1] = r[1];
              q[2] = r[2];
            }
          }
        }
    return at < 0 || best > this.cell * this.cell ? null : { q, d: Math.sqrt(best), t: at };
  }
  /** čísla ploch tělesa do vzdálenosti `tol` od bodu */
  faces(x: number, y: number, z: number, tol: number): number[] {
    const [a, b] = [[x, y, z].map((c, k) => this.ix(c - tol, k)), [x, y, z].map((c, k) => this.ix(c + tol, k))];
    const out: number[] = [];
    for (let k = a[2]; k <= b[2]; k++)
      for (let j = a[1]; j <= b[1]; j++)
        for (let i = a[0]; i <= b[0]; i++)
          for (const t of this.map.get(i + this.n[0] * (j + this.n[1] * k)) ?? []) {
            if (out.includes(this.s.f[t])) continue;
            const r = closest(this.s, t, x, y, z);
            if ((r[0] - x) ** 2 + (r[1] - y) ** 2 + (r[2] - z) ** 2 <= tol * tol) out.push(this.s.f[t]);
          }
    return out;
  }
}
/** vektor plochy trojúhelníku povrchu ×2 */
function normalOf(s: Surface, t: number): V3 {
  const [a, b, c] = [0, 1, 2].map((i) => 3 * s.t[3 * t + i]);
  const u = [0, 1, 2].map((k) => s.v[b + k] - s.v[a + k]);
  const w = [0, 1, 2].map((k) => s.v[c + k] - s.v[a + k]);
  return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
}
/** plocha tělesa pod trojúhelníkem sítě; -1 = trojúhelník sráží hranu a nepatří žádné */
function faceUnder(near: Near, x: ArrayLike<number>, a: number, b: number, c: number, h: number): number {
  const at = (p: number) => [x[3 * p], x[3 * p + 1], x[3 * p + 2]];
  const [A, B, C] = [at(a), at(b), at(c)];
  const u = [0, 1, 2].map((k) => B[k] - A[k]);
  const w = [0, 1, 2].map((k) => C[k] - A[k]);
  const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const l = Math.hypot(...m) || 1;
  const g = [0, 1, 2].map((k) => (A[k] + B[k] + C[k]) / 3);
  const same = (t: number) => {
    const q = normalOf(near.s, t);
    return m[0] * q[0] + m[1] * q[1] + m[2] * q[2] > 0.85 * l * Math.hypot(...q);
  };
  const f = near.find(g[0], g[1], g[2], same);
  if (!f || f.d > 0.3 * h) return -1;
  // rohy trojúhelníku musí ležet na jedné ploše; přes hladký přechod dvou ploch smí
  const tol = 2e-3 * h;
  const F = [A, B, C].map((p) => near.faces(p[0], p[1], p[2], tol));
  const one = F[0].filter((q) => F[1].includes(q) && F[2].includes(q));
  if (one.length) return one.includes(near.s.f[f.t]) ? near.s.f[f.t] : one[0];
  return f.d < 0.05 * h ? near.s.f[f.t] : -1;
}

/** nejbližší bod trojúhelníku (Ericson, Real-Time Collision Detection) */
function closest(s: Surface, t: number, px: number, py: number, pz: number): V3 {
  const v = s.v;
  const [i, j, k] = [3 * s.t[3 * t], 3 * s.t[3 * t + 1], 3 * s.t[3 * t + 2]];
  const [ax, ay, az] = [v[i], v[i + 1], v[i + 2]];
  const [ux, uy, uz] = [v[j] - ax, v[j + 1] - ay, v[j + 2] - az];
  const [wx, wy, wz] = [v[k] - ax, v[k + 1] - ay, v[k + 2] - az];
  const [ex, ey, ez] = [px - ax, py - ay, pz - az];
  const d1 = ux * ex + uy * ey + uz * ez;
  const d2 = wx * ex + wy * ey + wz * ez;
  if (d1 <= 0 && d2 <= 0) return [ax, ay, az];
  const uu = ux * ux + uy * uy + uz * uz;
  const uw = ux * wx + uy * wy + uz * wz;
  const ww = wx * wx + wy * wy + wz * wz;
  const d3 = d1 - uu;
  const d4 = d2 - uw;
  if (d3 >= 0 && d4 <= d3) return [ax + ux, ay + uy, az + uz];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const r = d1 / (d1 - d3);
    return [ax + r * ux, ay + r * uy, az + r * uz];
  }
  const d5 = d1 - uw;
  const d6 = d2 - ww;
  if (d6 >= 0 && d5 <= d6) return [ax + wx, ay + wy, az + wz];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const r = d2 / (d2 - d6);
    return [ax + r * wx, ay + r * wy, az + r * wz];
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const r = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return [ax + ux + r * (wx - ux), ay + uy + r * (wy - uy), az + uz + r * (wz - uz)];
  }
  const D = 1 / (va + vb + vc);
  return [ax + ux * vb * D + wx * vc * D, ay + uy * vb * D + wy * vc * D, az + uz * vb * D + wz * vc * D];
}

/** průsečíky přímek rovnoběžných s X (řady mřížky y, z) s povrchem – z nich se pozná uvnitř / vně */
function rows(s: Surface, y0: number, dy: number, ny: number, z0: number, dz: number, nz: number): Float64Array[] {
  const hit: number[][] = Array.from({ length: ny * nz }, () => []);
  const v = s.v;
  // nepatrné vyosení, aby přímka nešla přesně po hraně trojúhelníku (kraj kvádru leží na mřížce)
  const [ey, ez] = [dy * 1.2345e-6, dz * 2.7183e-6];
  for (let i = 0; i < s.t.length; i += 3) {
    const [a, b, c] = [3 * s.t[i], 3 * s.t[i + 1], 3 * s.t[i + 2]];
    const [ay, az, by, bz, cy, cz] = [v[a + 1], v[a + 2], v[b + 1], v[b + 2], v[c + 1], v[c + 2]];
    const D = (by - ay) * (cz - az) - (cy - ay) * (bz - az);
    if (D === 0) continue;
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - ey - y0) / dy));
    const j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - ey - y0) / dy));
    const k0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - ez - z0) / dz));
    const k1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - ez - z0) / dz));
    for (let k = k0; k <= k1; k++)
      for (let j = j0; j <= j1; j++) {
        const [y, z] = [y0 + j * dy + ey, z0 + k * dz + ez];
        const m = ((y - ay) * (cz - az) - (cy - ay) * (z - az)) / D;
        const n = ((by - ay) * (z - az) - (y - ay) * (bz - az)) / D;
        if (m < 0 || n < 0 || m + n > 1) continue;
        hit[j + ny * k].push(v[a] + m * (v[b] - v[a]) + n * (v[c] - v[a]));
      }
  }
  return hit.map((h) => Float64Array.from(h).sort());
}

/* ───────────────────────── síť ───────────────────────── */

/** objem čtyřstěnu ×6 (kladný = správně orientovaný) */
export const vol6 = (x: ArrayLike<number>, a: number, b: number, c: number, d: number): number => {
  const [ax, ay, az] = [x[3 * a], x[3 * a + 1], x[3 * a + 2]];
  const [ux, uy, uz] = [x[3 * b] - ax, x[3 * b + 1] - ay, x[3 * b + 2] - az];
  const [vx, vy, vz] = [x[3 * c] - ax, x[3 * c + 1] - ay, x[3 * c + 2] - az];
  const [wx, wy, wz] = [x[3 * d] - ax, x[3 * d + 1] - ay, x[3 * d + 2] - az];
  return ux * (vy * wz - vz * wy) - uy * (vx * wz - vz * wx) + uz * (vx * wy - vy * wx);
};
/** kvalita 0 až 1 (1 = pravidelný čtyřstěn): objem ku součtu čtverců hran */
function quality(x: ArrayLike<number>, a: number, b: number, c: number, d: number): number {
  const V = vol6(x, a, b, c, d) / 6;
  if (V <= 0) return V < 0 ? -1 : 0;
  let s = 0;
  const p = [a, b, c, d];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) for (let k = 0; k < 3; k++) s += (x[3 * p[i] + k] - x[3 * p[j] + k]) ** 2;
  return (12 * Math.cbrt(9 * V * V)) / s;
}

const grow = (n: number) => Math.ceil(n * 1.5) + 1024;
class Nums {
  a: Float64Array;
  n = 0;
  constructor(size = 1024) {
    this.a = new Float64Array(size);
  }
  push3(x: number, y: number, z: number) {
    if (this.n + 3 > this.a.length) {
      const b = new Float64Array(grow(this.a.length));
      b.set(this.a);
      this.a = b;
    }
    this.a[this.n++] = x;
    this.a[this.n++] = y;
    this.a[this.n++] = z;
  }
}

/** chybí-li místo mezi stěnami, síť se nepostaví – volající zmenší prvek */
export class MeshError extends Error {}

/** přepočet souřadnic po osách: skutečná poloha `real` ↔ poloha v mřížce `grid` (po částech přímka) */
type Warp = { real: number[]; grid: number[] }[];
const along = (a: readonly number[], b: readonly number[], x: number): number => {
  let i = 1;
  while (i < a.length - 1 && x > a[i]) i++;
  return b[i - 1] + ((x - a[i - 1]) / (a[i] - a[i - 1])) * (b[i] - b[i - 1]);
};

/**
 * Rovné plochy kolmé na osy mají padnout na roviny mřížky (pásnice, stojina, osazení). Jinak se jejich hrana zkusí jen dotáhnout,
 * a kde to nejde, zůstane sražená: falešný vrub, na kterém vyjde napětí i o polovinu větší. Null = žádná taková plocha uvnitř není.
 */
function warpOf(s: Surface, size: number): Warp | null {
  let inner = false;
  const out = [0, 1, 2].map((k) => {
    let [lo, hi] = [Infinity, -Infinity];
    const at = new Map<number, number>();
    for (let i = 0; i < s.t.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((q) => [0, 1, 2].map((j) => s.v[3 * s.t[i + q] + ((k + j) % 3)]));
      lo = Math.min(lo, a[0], b[0], c[0]);
      hi = Math.max(hi, a[0], b[0], c[0]);
      if (Math.max(a[0], b[0], c[0]) - Math.min(a[0], b[0], c[0]) > 1e-6 * size) continue;
      const key = Math.round((a[0] / size) * 1e5);
      at.set(key, (at.get(key) ?? 0) + Math.abs((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])) / 2);
    }
    const real = [lo, hi];
    for (const [key, area] of [...at].sort((a, b) => b[1] - a[1])) {
      const x = (key * size) / 1e5;
      if (area > 0.25 * size * size && real.every((y) => Math.abs(x - y) >= 0.45 * size)) real.push(x);
    }
    real.sort((a, b) => a - b);
    inner ||= real.length > 2;
    const grid = [real[0]];
    for (let i = 1; i < real.length; i++) grid.push(grid[i - 1] + size * Math.max(1, Math.round((real[i] - real[i - 1]) / size)));
    return { real, grid };
  });
  return inner ? out : null;
}

/** povrch v souřadnicích mřížky: trojúhelníky se rozříznou v rovinách zlomu a vrcholy se přepočtou */
function bend(s: Surface, w: Warp): Surface {
  const v = Array.from(s.v);
  let t = Array.from(s.t);
  let f = Array.from(s.f);
  w.forEach(({ real }, k) => {
    for (const c of real.slice(1, -1)) {
      const made = new Map<string, number>();
      const eps = 1e-5 * (real[real.length - 1] - real[0]);
      const side = (i: number) => (Math.abs(v[3 * i + k] - c) <= eps ? 0 : v[3 * i + k] > c ? 1 : -1);
      const cut = (a: number, b: number): number => {
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        let id = made.get(key);
        if (id === undefined) {
          const [p, q] = a < b ? [a, b] : [b, a];
          const r = (c - v[3 * p + k]) / (v[3 * q + k] - v[3 * p + k]);
          id = v.length / 3;
          for (let j = 0; j < 3; j++) v.push(j === k ? c : v[3 * p + j] + r * (v[3 * q + j] - v[3 * p + j]));
          made.set(key, id);
        }
        return id;
      };
      const [T, F]: [number[], number[]] = [[], []];
      for (let i = 0; i < t.length; i += 3) {
        const p = [t[i], t[i + 1], t[i + 2]];
        const d = p.map(side);
        if (!d.includes(1) || !d.includes(-1)) {
          T.push(...p);
          F.push(f[i / 3]);
          continue;
        }
        for (const way of [1, -1]) {
          const poly: number[] = [];
          for (let e = 0; e < 3; e++) {
            const n = (e + 1) % 3;
            if (d[e] !== -way) poly.push(p[e]);
            if (d[e] * d[n] < 0) poly.push(cut(p[e], p[n]));
          }
          for (let e = 2; e < poly.length; e++) {
            T.push(poly[0], poly[e - 1], poly[e]);
            F.push(f[i / 3]);
          }
        }
      }
      [t, f] = [T, F];
    }
  });
  return { v: v.map((x, i) => along(w[i % 3].real, w[i % 3].grid, x)), t, f };
}

/**
 * Síť s prvky o velikosti přibližně `size`. `nodes` = nejvíc uzlů mřížky, než se výpočet odmítne (paměť).
 */
export function tetMesh(real: Surface, size: number, maxCells = 4_000_000): TetMesh {
  const warp = warpOf(real, size);
  const s = warp ? bend(real, warp) : real;
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < s.t.length; i++)
    for (let k = 0; k < 3; k++) {
      const c = s.v[3 * s.t[i] + k];
      if (c < lo[k]) lo[k] = c;
      if (c > hi[k]) hi[k] = c;
    }
  if (!(hi[0] > lo[0]) || !(hi[1] > lo[1]) || !(hi[2] > lo[2])) throw new MeshError("empty");
  // celý počet krychliček na délku tělesa v každé ose: kraje tělesa padnou na uzly
  const n = [0, 1, 2].map((k) => Math.max(1, Math.round((hi[k] - lo[k]) / size)));
  const d = [0, 1, 2].map((k) => (hi[k] - lo[k]) / n[k]);
  // jedna řada krychliček navíc okolo
  const N = n.map((x) => x + 2);
  const o = [0, 1, 2].map((k) => lo[k] - d[k]);
  if (N[0] * N[1] * N[2] > maxCells) throw new MeshError("size");
  const hMax = Math.max(...d);
  const hMin = Math.min(...d);
  // uzly: rohy (N+1)³ a středy N³
  const [A, B, C] = [N[0] + 1, N[1] + 1, N[2] + 1];
  const nCorner = A * B * C;
  const nLat = nCorner + N[0] * N[1] * N[2];
  const cid = (i: number, j: number, k: number) => i + A * (j + B * k);
  const mid = (i: number, j: number, k: number) => nCorner + i + N[0] * (j + N[1] * k);
  const X = new Nums(3 * nLat + 4096);
  for (let k = 0; k < C; k++) for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) X.push3(o[0] + i * d[0], o[1] + j * d[1], o[2] + k * d[2]);
  for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) X.push3(o[0] + (i + 0.5) * d[0], o[1] + (j + 0.5) * d[1], o[2] + (k + 0.5) * d[2]);

  // vzdálenost se znaménkem (+ uvnitř); daleko od povrchu stačí znaménko
  const near = new Near(s, lo, hi, hMax * 1.01);
  const phi = new Float64Array(nLat);
  const eps = 1e-5 * hMin;
  const sign = (row: Float64Array, x: number) => {
    let c = 0;
    while (c < row.length && row[c] < x) c++;
    return c & 1 ? 1 : -1;
  };
  const lattice = (from: number, ni: number, nj: number, nk: number, sh: number) => {
    const R = rows(s, o[1] + sh * d[1], d[1], nj, o[2] + sh * d[2], d[2], nk);
    for (let k = 0; k < nk; k++) {
      tick("mesh", (sh ? 0.2 : 0) + (0.2 * k) / nk);
      for (let j = 0; j < nj; j++) {
        const r = R[j + nj * k];
        for (let i = 0; i < ni; i++) {
          const p = from + i + ni * (j + nj * k);
          const f = near.find(X.a[3 * p], X.a[3 * p + 1], X.a[3 * p + 2]);
          phi[p] = f && f.d < eps ? 0 : sign(r, X.a[3 * p]) * (f ? f.d : hMax * 1.01);
        }
      }
    }
  };
  lattice(0, A, B, C, 0);
  lattice(nCorner, N[0], N[1], N[2], 0.5);

  // hrany mřížky: 6 dlouhých k uzlům téže podmřížky, 8 krátkých k druhé
  const nb: number[] = [];
  const neighbours = (p: number): number[] => {
    nb.length = 0;
    const c = p < nCorner;
    const [a, b] = c ? [A, B] : [N[0], N[1]];
    const g = c ? C : N[2];
    const q = c ? p : p - nCorner;
    const [i, j, k] = [q % a, Math.floor(q / a) % b, Math.floor(q / (a * b))];
    const base = c ? 0 : nCorner;
    if (i > 0) nb.push(base + q - 1);
    if (i < a - 1) nb.push(base + q + 1);
    if (j > 0) nb.push(base + q - a);
    if (j < b - 1) nb.push(base + q + a);
    if (k > 0) nb.push(base + q - a * b);
    if (k < g - 1) nb.push(base + q + a * b);
    for (let z = 0; z < 2; z++)
      for (let y = 0; y < 2; y++)
        for (let x = 0; x < 2; x++) {
          const [I, J, K] = c ? [i - x, j - y, k - z] : [i + x, j + y, k + z];
          if (!c) nb.push(cid(I, J, K));
          else if (I >= 0 && J >= 0 && K >= 0 && I < N[0] && J < N[1] && K < N[2]) nb.push(mid(I, J, K));
        }
    return nb;
  };
  /** průsečík hrany s povrchem: podle vzdáleností obou konců, pak dotažený na skutečný povrch */
  const cut = (a: number, b: number): V3 => {
    const t = phi[a] / (phi[a] - phi[b]);
    const q = [0, 1, 2].map((k) => X.a[3 * a + k] + t * (X.a[3 * b + k] - X.a[3 * a + k])) as V3;
    const f = near.find(q[0], q[1], q[2]);
    return f && f.d < 0.25 * hMin ? f.q : q;
  };
  // uzel mřížky těsně u povrchu se na povrch posune (jinak by u něj vznikl placatý prvek)
  for (let p = 0; p < nLat; p++) {
    if (phi[p] === 0 || Math.abs(phi[p]) > hMax) continue;
    let best = Infinity;
    let to: V3 | null = null;
    const list = neighbours(p);
    for (let e = 0; e < list.length; e++) {
      const q = list[e];
      if (phi[p] * phi[q] >= 0) continue;
      const t = phi[p] / (phi[p] - phi[q]);
      const long = p < nCorner === q < nCorner;
      if (t > (long ? 0.24999 : 0.41189) || t > best) continue;
      best = t;
      to = cut(p, q);
    }
    if (!to) continue;
    phi[p] = 0;
    X.a.set(to, 3 * p);
  }

  // čtyřstěny: dva středy sousedních krychliček + hrana jejich společné stěny
  const tet: number[] = [];
  const cuts = new Map<number, number>();
  const cutId = (a: number, b: number): number => {
    const key = a < b ? a * nLat + b : b * nLat + a;
    let id = cuts.get(key);
    if (id === undefined) {
      id = X.n / 3;
      const q = cut(a, b);
      X.push3(q[0], q[1], q[2]);
      cuts.set(key, id);
    }
    return id;
  };
  const add = (a: number, b: number, c: number, e: number) => {
    if (a === b || a === c || a === e || b === c || b === e || c === e) return;
    if (vol6(X.a, a, b, c, e) > 0) tet.push(a, b, c, e);
    else tet.push(a, c, b, e);
  };
  /** klín (a0 a1 a2 | b0 b1 b2): úhlopříčky vedou vždy z uzlu s nejnižším číslem → sousední prvky na sebe sednou */
  const prism = (p: number[]) => {
    let m = 0;
    for (let i = 1; i < 6; i++) if (p[i] < p[m]) m = i;
    if (m > 2) p = [p[3], p[4], p[5], p[0], p[1], p[2]];
    const r = m % 3;
    const [a0, a1, a2, b0, b1, b2] = [p[r], p[(r + 1) % 3], p[(r + 2) % 3], p[3 + r], p[3 + ((r + 1) % 3)], p[3 + ((r + 2) % 3)]];
    add(a0, b0, b1, b2);
    if (Math.min(a1, b2) < Math.min(a2, b1)) {
      add(a0, a1, a2, b2);
      add(a0, a1, b2, b1);
    } else {
      add(a0, a1, a2, b1);
      add(a0, a2, b2, b1);
    }
  };
  const inside = (p: number[]): boolean => {
    const c = [0, 1, 2].map((k) => p.reduce((q, i) => q + X.a[3 * i + k], 0) / 4);
    const r = rows(s, c[1], hMin, 1, c[2], hMin, 1)[0];
    return sign(r, c[0]) > 0;
  };
  const one = (a: number, b: number, c: number, e: number) => {
    const p = [a, b, c, e];
    const P = p.filter((i) => phi[i] > 0);
    const M = p.filter((i) => phi[i] < 0);
    if (!P.length) {
      // celý čtyřstěn na povrchu: patří dovnitř jen podle svého středu (tenká stěna)
      if (!M.length && inside(p)) add(a, b, c, e);
      return;
    }
    if (!M.length) return add(a, b, c, e);
    const Z = p.filter((i) => phi[i] === 0);
    if (P.length === 1) {
      const [x, y, z] = [...M.map((m) => cutId(P[0], m)), ...Z];
      return add(P[0], x, y, z);
    }
    if (P.length === 3) return prism([...P, ...P.map((q) => cutId(q, M[0]))]);
    if (M.length === 2) return prism([P[0], cutId(P[0], M[0]), cutId(P[0], M[1]), P[1], cutId(P[1], M[0]), cutId(P[1], M[1])]);
    // jehlan: čtyřúhelník P0 P1 c1 c0 a vrchol na povrchu
    const [c0, c1] = [cutId(P[0], M[0]), cutId(P[1], M[0])];
    if (Math.min(P[0], c1) < Math.min(P[1], c0)) {
      add(P[0], P[1], c1, Z[0]);
      add(P[0], c1, c0, Z[0]);
    } else {
      add(P[0], P[1], c0, Z[0]);
      add(P[1], c1, c0, Z[0]);
    }
  };
  for (let k = 0; k < N[2]; k++)
    for (let j = 0; j < N[1]; j++)
      for (let i = 0; i < N[0]; i++) {
        const m = mid(i, j, k);
        if (i + 1 < N[0]) {
          const q = mid(i + 1, j, k);
          const f = [cid(i + 1, j, k), cid(i + 1, j + 1, k), cid(i + 1, j + 1, k + 1), cid(i + 1, j, k + 1)];
          for (let e = 0; e < 4; e++) one(m, q, f[e], f[(e + 1) & 3]);
        }
        if (j + 1 < N[1]) {
          const q = mid(i, j + 1, k);
          const f = [cid(i, j + 1, k), cid(i + 1, j + 1, k), cid(i + 1, j + 1, k + 1), cid(i, j + 1, k + 1)];
          for (let e = 0; e < 4; e++) one(m, q, f[e], f[(e + 1) & 3]);
        }
        if (k + 1 < N[2]) {
          const q = mid(i, j, k + 1);
          const f = [cid(i, j, k + 1), cid(i + 1, j, k + 1), cid(i + 1, j + 1, k + 1), cid(i, j + 1, k + 1)];
          for (let e = 0; e < 4; e++) one(m, q, f[e], f[(e + 1) & 3]);
        }
      }
  if (!tet.length) throw new MeshError("coarse");
  return finish(s, near, X.a.subarray(0, X.n), tet, hMin, hMax, warp && { warp, real });
}

/** trojúhelníky, které patří jen jednomu čtyřstěnu (povrch sítě), ven orientované */
export function skin(tet: ArrayLike<number>, nodes: number): number[] {
  const F = [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]];
  // tři čísla uzlů v jednom čísle; nad 2e5 uzlů by se už nevešla přesně
  if (nodes > 200_000) throw new MeshError("size");
  const seen = new Map<number, number>();
  const key = (a: number, b: number, c: number) => {
    const [lo, hi] = [Math.min(a, b, c), Math.max(a, b, c)];
    return (lo * nodes + (a + b + c - lo - hi)) * nodes + hi;
  };
  const at = (e: number) => F[e & 3].map((k) => tet[(e >> 2) * 4 + k]);
  for (let e = 0; e < tet.length; e++) {
    const [a, b, c] = at(e);
    const k = key(a, b, c);
    if (!seen.delete(k)) seen.set(k, e);
  }
  const out: number[] = [];
  for (const e of seen.values()) out.push(...at(e));
  return out;
}

/** hrany tělesa (zlom víc než 25° nebo okraj plochy se zlomem) a jejich rohy */
function features(s: Surface): { edges: number[]; corners: V3[] } {
  const keyOf = new Map<string, number>();
  const at: V3[] = [];
  const id = (i: number) => {
    const p = [0, 1, 2].map((k) => s.v[3 * i + k]) as V3;
    const key = p.map((c) => Math.round(c * 1e4)).join();
    let q = keyOf.get(key);
    if (q === undefined) {
      q = at.length;
      at.push(p);
      keyOf.set(key, q);
    }
    return q;
  };
  const E = new Map<string, { a: number; b: number; n: V3[] }>();
  for (let i = 0; i < s.t.length; i += 3) {
    const t = [id(s.t[i]), id(s.t[i + 1]), id(s.t[i + 2])];
    const [a, b, c] = t.map((x) => at[x]);
    const u = [0, 1, 2].map((k) => b[k] - a[k]);
    const w = [0, 1, 2].map((k) => c[k] - a[k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n);
    if (!(l > 0)) continue;
    for (let e = 0; e < 3; e++) {
      const [p, q] = [t[e], t[(e + 1) % 3]];
      if (p === q) continue;
      const key = p < q ? `${p},${q}` : `${q},${p}`;
      const x = E.get(key) ?? { a: p, b: q, n: [] };
      x.n.push(n.map((v) => v / l) as V3);
      E.set(key, x);
    }
  }
  const edges: number[] = [];
  const dirs = new Map<number, V3[]>();
  for (const e of E.values()) {
    if (e.n.length !== 2 || e.n[0][0] * e.n[1][0] + e.n[0][1] * e.n[1][1] + e.n[0][2] * e.n[1][2] > Math.cos((25 * Math.PI) / 180)) continue;
    const [a, b] = [at[e.a], at[e.b]];
    edges.push(...a, ...b);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const u = [0, 1, 2].map((k) => (b[k] - a[k]) / l) as V3;
    (dirs.get(e.a) ?? dirs.set(e.a, []).get(e.a)!).push(u);
    (dirs.get(e.b) ?? dirs.set(e.b, []).get(e.b)!).push(u.map((x) => -x) as V3);
  }
  // roh: hrana tu končí, větví se, nebo se láme
  const corners = [...dirs].filter(([, u]) => u.length !== 2 || u[0][0] * u[1][0] + u[0][1] * u[1][1] + u[0][2] * u[1][2] > -Math.cos((35 * Math.PI) / 180)).map(([i]) => at[i]);
  return { edges, corners };
}

function finish(s: Surface, near: Near, X: Float64Array, tet: number[], hMin: number, hMax: number, back: { warp: Warp; real: Surface } | null): TetMesh {
  // jen použité uzly
  const map = new Int32Array(X.length / 3).fill(-1);
  let n = 0;
  for (const i of tet) if (map[i] < 0) map[i] = n++;
  let x = new Float64Array(3 * n);
  map.forEach((m, i) => m >= 0 && x.set(X.subarray(3 * i, 3 * i + 3), 3 * m));
  let T = Uint32Array.from(tet, (i) => map[i]);

  // dotažení uzlů povrchu na rohy a hrany tělesa; posun, který by pokazil prvek, se nepoužije
  tick("mesh", 0.55);
  const sk = skin(T, n);
  const onSkin = new Set(sk);
  const around: number[][] = Array.from({ length: n }, () => []);
  for (let e = 0; e < T.length; e++) around[T[e]].push(e >> 2);
  const worst = (p: number) => Math.min(...around[p].map((e) => quality(x, T[4 * e], T[4 * e + 1], T[4 * e + 2], T[4 * e + 3])));
  const move = (p: number, q: ArrayLike<number>, limit = 0.08): boolean => {
    const old = x.slice(3 * p, 3 * p + 3);
    const was = worst(p);
    x.set([q[0], q[1], q[2]], 3 * p);
    if (worst(p) >= Math.min(limit, 0.6 * was)) return true;
    x.set(old, 3 * p);
    return false;
  };
  /** uzly uvnitř tělesa u vybraných prvků do těžiště sousedů, když se tím nejhorší prvek zlepší */
  const relax = (els: Set<number>) => {
    const inner = new Set<number>();
    for (const e of els) for (let k = 0; k < 4; k++) if (!onSkin.has(T[4 * e + k])) inner.add(T[4 * e + k]);
    for (const p of inner) {
      const c = [0, 0, 0];
      const N = new Set(around[p].flatMap((e) => [0, 1, 2, 3].map((k) => T[4 * e + k])));
      N.delete(p);
      for (const q of N) for (let k = 0; k < 3; k++) c[k] += x[3 * q + k] / N.size;
      const old = x.slice(3 * p, 3 * p + 3);
      const was = worst(p);
      x.set(c, 3 * p);
      if (worst(p) < was) x.set(old, 3 * p);
    }
  };
  const fixed = new Set<number>();
  const { edges, corners } = features(s);
  const bin = (p: ArrayLike<number>) => [0, 1, 2].map((k) => Math.floor(p[k] / hMax)).join();
  const grid = new Map<string, number[]>();
  for (const p of onSkin) {
    const k = bin(x.subarray(3 * p, 3 * p + 3));
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(p);
  }
  const nearNodes = (q: ArrayLike<number>): number[] => {
    const c = [0, 1, 2].map((k) => Math.floor(q[k] / hMax));
    const out: number[] = [];
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) out.push(...(grid.get([c[0] + i, c[1] + j, c[2] + k].join()) ?? []));
    return out;
  };
  const dist = (p: number, q: ArrayLike<number>) => Math.hypot(x[3 * p] - q[0], x[3 * p + 1] - q[1], x[3 * p + 2] - q[2]);
  for (const c of corners) {
    const list = nearNodes(c).filter((p) => !fixed.has(p) && dist(p, c) < 0.6 * hMin).sort((a, b) => dist(a, c) - dist(b, c));
    const p = list.slice(0, 3).find((q) => move(q, c));
    if (p !== undefined) fixed.add(p);
  }
  // hrany: nejbližší bod úsečky; úseky delší než prvek se projdou po krocích
  const toEdges = (reach: number, ok: (p: number) => boolean, limit: number) => {
    const best = new Map<number, { d: number; q: V3 }>();
    for (let e = 0; e < edges.length; e += 6) {
      const a = edges.slice(e, e + 3);
      const u = [0, 1, 2].map((k) => edges[e + 3 + k] - a[k]);
      const ll = u[0] ** 2 + u[1] ** 2 + u[2] ** 2;
      const steps = Math.max(1, Math.ceil(Math.sqrt(ll) / hMax));
      const seen = new Set<number>();
      for (let i = 0; i <= steps; i++)
        for (const p of nearNodes(a.map((c, k) => c + (u[k] * i) / steps))) {
          if (seen.has(p) || fixed.has(p) || !ok(p)) continue;
          seen.add(p);
          const t = Math.max(0, Math.min(1, [0, 1, 2].reduce((q, k) => q + (x[3 * p + k] - a[k]) * u[k], 0) / ll));
          const q = [0, 1, 2].map((k) => a[k] + t * u[k]) as V3;
          const dd = dist(p, q);
          if (dd < reach * hMin && dd < (best.get(p)?.d ?? Infinity)) best.set(p, { d: dd, q });
        }
    }
    for (const [p, b] of [...best].sort((a, b) => a[1].d - b[1].d)) if (move(p, b.q, limit)) fixed.add(p);
  };
  toEdges(0.45, () => true, 0.08);
  // co ještě sráží hranu tělesa: dotáhne se vzdálenější uzel, okolí uvnitř se srovná
  for (const [turn, [reach, limit]] of [[0.8, 0.08], [1.1, 0.05], [1.1, 0.04]].entries()) {
    tick("mesh", 0.65 + 0.08 * turn);
    const cut = new Set<number>();
    for (let i = 0; i < sk.length; i += 3) if (faceUnder(near, x, sk[i], sk[i + 1], sk[i + 2], hMin) < 0) for (let k = 0; k < 3; k++) cut.add(sk[i + k]);
    if (!cut.size) break;
    relax(new Set([...cut].flatMap((p) => around[p])));
    toEdges(reach, (p) => cut.has(p), limit);
  }

  ({ x, T } = solid(x, T));
  tick("mesh", 0.9);
  if (!back) return quadratic(s, near, x, T, hMin, hMax);
  // zpět do skutečných souřadnic; středy hran se dělají až tam, aby hrany prvků zůstaly rovné
  const r = back.real;
  const box = [0, 1, 2].map((k) => back.warp[k].real);
  x = x.map((c, i) => along(back.warp[i % 3].grid, back.warp[i % 3].real, c));
  // převod je po úsecích různě natažený: tenký prvek přes rozhraní úseků se jím může překlopit (LT28-19, píst tlumiče s drážkami)
  ({ x, T } = solid(x, T));
  return quadratic(r, new Near(r, box.map((b) => b[0]) as V3, box.map((b) => b[b.length - 1]) as V3, hMax * 1.5), x, T, hMin, hMax);
}

/** placaté a překlopené prvky dovnitř nepatří, nulový objem by rozbil výpočet; zůstane největší souvislý kus a jen použité uzly */
function solid(x: Float64Array, T: Uint32Array): { x: Float64Array<ArrayBuffer>; T: Uint32Array<ArrayBuffer> } {
  const keep: number[] = [];
  for (let e = 0; e < T.length; e += 4) if (quality(x, T[e], T[e + 1], T[e + 2], T[e + 3]) > 1e-3) keep.push(T[e], T[e + 1], T[e + 2], T[e + 3]);
  const all = biggest(keep, x.length / 3);
  const map = new Int32Array(x.length / 3).fill(-1);
  let c = 0;
  for (const i of all) if (map[i] < 0) map[i] = c++;
  const y = new Float64Array(3 * c);
  map.forEach((m, i) => m >= 0 && y.set(x.subarray(3 * i, 3 * i + 3), 3 * m));
  return { x: y, T: Uint32Array.from(all, (i) => map[i]) };
}

/** největší souvislý kus sítě (drobek oddělený ostrou špičkou by se při zatížení odletěl) */
function biggest(t: number[], n: number): number[] {
  const up = Int32Array.from({ length: n }, (_, i) => i);
  const root = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let e = 0; e < t.length; e += 4) for (let k = 1; k < 4; k++) up[root(t[e + k])] = root(t[e]);
  const cnt = new Map<number, number>();
  for (let e = 0; e < t.length; e += 4) cnt.set(root(t[e]), (cnt.get(root(t[e])) ?? 0) + 1);
  const top = [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0];
  const out: number[] = [];
  for (let e = 0; e < t.length; e += 4) if (root(t[e]) === top) out.push(t[e], t[e + 1], t[e + 2], t[e + 3]);
  return out;
}

/** body, ve kterých se hlídá překlopení prvku: rohy a Gaussovy body (souřadnice L0…L3) */
const CHECK = [1, 0.5854101966249685].flatMap((a) => [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((k) => (k === i ? a : (1 - a) / 3))));

/** nejmenší determinant prvku (6× objem) – plochý prvek u oblé stěny se dotažením středu hrany může překlopit */
function worst(X: ArrayLike<number>, el: ArrayLike<number>, e: number): number {
  let min = Infinity;
  for (const L of CHECK) {
    const J = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) J[3 * i + k] += (4 * L[i] - 1) * X[3 * el[10 * e + i] + k];
    EDGE10.forEach(([a, b], i) => {
      for (let k = 0; k < 3; k++) {
        const c = 4 * X[3 * el[10 * e + 4 + i] + k];
        J[3 * a + k] += L[b] * c;
        J[3 * b + k] += L[a] * c;
      }
    });
    const [u, v, w] = [3, 6, 9].map((o) => [J[o] - J[0], J[o + 1] - J[1], J[o + 2] - J[2]]);
    min = Math.min(min, u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0]));
  }
  return min;
}

/** prvku, který by se dotažením středů na oblou plochu překlopil, se středy vrátí na přímku (MO28-06: celý kotouč s dírou) */
function straighten(X: Float64Array, el: Uint32Array, corners: number, mids: readonly number[]): void {
  const flat = (m: number) => [0, 1, 2].every((k) => X[3 * m + k] === mids[3 * (m - corners) + k]);
  for (let again = true; again; ) {
    again = false;
    for (let e = 0; e < el.length / 10; e++) {
      const curved = [4, 5, 6, 7, 8, 9].map((k) => el[10 * e + k]).filter((m) => !flat(m));
      if (!curved.length || worst(X, el, e) > 0.1 * vol6(X, el[10 * e], el[10 * e + 1], el[10 * e + 2], el[10 * e + 3])) continue;
      for (const m of curved) for (let k = 0; k < 3; k++) X[3 * m + k] = mids[3 * (m - corners) + k];
      again = true;
    }
  }
}

/** středy hran (kvadratické prvky), na povrchu dotažené na skutečnou plochu; plocha tělesa u každého vnějšího trojúhelníku */
function quadratic(s: Surface, near: Near, x: Float64Array, T: Uint32Array, hMin: number, hMax: number): TetMesh {
  const n = x.length / 3;
  const ids = new Map<number, number>();
  const mids: number[] = [];
  const midOf = (a: number, b: number) => {
    const key = a < b ? a * n + b : b * n + a;
    let id = ids.get(key);
    if (id === undefined) {
      id = n + ids.size;
      ids.set(key, id);
      for (let k = 0; k < 3; k++) mids.push((x[3 * a + k] + x[3 * b + k]) / 2);
    }
    return id;
  };
  const E = T.length / 4;
  const el = new Uint32Array(10 * E);
  let volume = 0;
  for (let e = 0; e < E; e++) {
    const p = [T[4 * e], T[4 * e + 1], T[4 * e + 2], T[4 * e + 3]];
    el.set(p, 10 * e);
    EDGE10.forEach(([a, b], i) => (el[10 * e + 4 + i] = midOf(p[a], p[b])));
    volume += vol6(x, p[0], p[1], p[2], p[3]) / 6;
  }
  const X = new Float64Array(x.length + mids.length);
  X.set(x);
  X.set(mids, x.length);
  const sk = skin(T, n);
  const bt = new Uint32Array(2 * sk.length);
  const bf = new Int32Array(sk.length / 3);
  for (let i = 0; i < sk.length; i += 3) {
    const [a, b, c] = [sk[i], sk[i + 1], sk[i + 2]];
    bt.set([a, b, c, midOf(a, b), midOf(b, c), midOf(c, a)], 2 * i);
    bf[i / 3] = faceUnder(near, x, a, b, c, hMin);
  }
  // střed hrany na oblou plochu (jen uvnitř jedné plochy tělesa a jen malý posun)
  const faceOf = new Map<number, number>();
  for (let i = 0; i < bf.length; i++)
    for (let k = 3; k < 6; k++) {
      const m = bt[6 * i + k];
      faceOf.set(m, faceOf.has(m) && faceOf.get(m) !== bf[i] ? -2 : bf[i]);
    }
  for (const [m, f] of faceOf) {
    if (f < 0) continue;
    const q = near.find(X[3 * m], X[3 * m + 1], X[3 * m + 2], (t) => s.f[t] === f);
    if (q && q.d > 1e-9 * hMin && q.d < 0.12 * hMin) X.set(q.q, 3 * m);
  }
  straighten(X, el, n, mids);
  return { x: X, el, corners: n, bt, bf, h: Math.sqrt(hMin * hMax), volume };
}
