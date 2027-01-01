/** Vlna 28, 3T28-01 – síť tělesa pro tisk: uzavřenost, objem, otočení, rozšíření děr. Čisté funkce. */
import { weld } from "../formats/mesh-io";
import type { Vec3 } from "../types";

export type Mesh = { x: Float64Array; t: Uint32Array };
export type Mat = readonly number[]; // 3×3 po řádcích
export type Hole = { axis: Vec3; from: Vec3; to: Vec3; radius: number; faces: number[]; span: number };

export const IDENTITY: Mat = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const mul = (a: Mat, b: Mat): number[] => Array.from({ length: 9 }, (_, i) => a[3 * Math.floor(i / 3)] * b[i % 3] + a[3 * Math.floor(i / 3) + 1] * b[3 + (i % 3)] + a[3 * Math.floor(i / 3) + 2] * b[6 + (i % 3)]);
export const apply = (m: Mat, p: ArrayLike<number>, o = 0): Vec3 => [m[0] * p[o] + m[1] * p[o + 1] + m[2] * p[o + 2], m[3] * p[o] + m[4] * p[o + 1] + m[5] * p[o + 2], m[6] * p[o] + m[7] * p[o + 1] + m[8] * p[o + 2]];
/** otočení, které zadaný směr dílu položí dolů (nejkratší cestou, ať se díl zbytečně netočí kolem svislice) */
export function layDown(d: Vec3): number[] {
  const l = Math.hypot(...d) || 1;
  const [x, y, z] = [d[0] / l, d[1] / l, d[2] / l];
  // d → −Z: osa = d × (0,0,−1) = (−y, x, 0), cos = −z
  const c = -z;
  if (c > 1 - 1e-12) return [...IDENTITY];
  if (c < -1 + 1e-12) return [1, 0, 0, 0, -1, 0, 0, 0, -1];
  const [vx, vy] = [-y, x];
  const k = 1 / (1 + c);
  return [1 - k * vy * vy, k * vx * vy, vy, k * vx * vy, 1 - k * vx * vx, -vx, -vy, vx, c];
}
export function turn(rx: number, ry: number, rz: number): number[] {
  const [a, b, c] = [rx, ry, rz].map((v) => (v * Math.PI) / 180);
  const r = (v: number) => (Math.abs(v) < 1e-15 ? 0 : v);
  const X = [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
  const Y = [Math.cos(b), 0, Math.sin(b), 0, 1, 0, -Math.sin(b), 0, Math.cos(b)];
  const Z = [Math.cos(c), -Math.sin(c), 0, Math.sin(c), Math.cos(c), 0, 0, 0, 1];
  return mul(Z, mul(Y, X)).map(r);
}
/** úhly otočení kolem X, Y, Z (v tomto pořadí) – aby šlo natočení zopakovat v jiném programu */
export function angles(m: Mat): Vec3 {
  const d = 180 / Math.PI;
  const b = Math.asin(Math.max(-1, Math.min(1, -m[6])));
  const lock = Math.abs(m[6]) > 1 - 1e-9;
  const a = lock ? Math.atan2(-m[5], m[4]) : Math.atan2(m[7], m[8]);
  const c = lock ? 0 : Math.atan2(m[3], m[0]);
  return [a * d, b * d, c * d].map((v) => Math.round(v * 100) / 100 + 0) as Vec3;
}

export function solidMesh(vertices: Float32Array, triangles: Uint32Array): Mesh {
  const w = weld(vertices, triangles);
  return { x: Float64Array.from(w.positions), t: w.indices };
}
export type Shape = { /** hrany, které nemají právě jednoho souseda */ open: number; at: Vec3 | null; volume: number; area: number; triangles: number; /** těžiště */ c: Vec3; box: [Vec3, Vec3] };
/** uzavřenost (každá hrana jednou tam a jednou zpět), objem podle Gaussovy věty, plocha, těžiště */
export function shapeOf(m: Mesh): Shape {
  const { x, t } = m;
  const n = x.length / 3;
  const edges = new Map<number, number>();
  let [vol, area] = [0, 0];
  const c: Vec3 = [0, 0, 0];
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < x.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], x[i]);
    hi[i % 3] = Math.max(hi[i % 3], x[i]);
  }
  const o = lo.map((v, k) => (v + hi[k]) / 2); // objem počítaný kolem středu dílu: daleko od počátku by se ztrácela přesnost
  for (let i = 0; i < t.length; i += 3) {
    const v = [t[i], t[i + 1], t[i + 2]];
    for (let k = 0; k < 3; k++) {
      const [a, b] = [v[k], v[(k + 1) % 3]];
      const key = a < b ? a * n + b : b * n + a;
      const was = edges.get(key) ?? 0;
      // dolních 16 bitů tam, horních zpět
      const now = was + (a < b ? 1 : 65536);
      if (now === 65537) edges.delete(key);
      else edges.set(key, now);
    }
    const p = v.map((q) => [x[3 * q] - o[0], x[3 * q + 1] - o[1], x[3 * q + 2] - o[2]]);
    const [u, w] = [p[1].map((q, k) => q - p[0][k]), p[2].map((q, k) => q - p[0][k])];
    const g = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    area += Math.hypot(...g) / 2;
    const dv = (p[0][0] * g[0] + p[0][1] * g[1] + p[0][2] * g[2]) / 6;
    vol += dv;
    for (let k = 0; k < 3; k++) c[k] += (dv * (p[0][k] + p[1][k] + p[2][k])) / 4;
  }
  const first = edges.keys().next().value as number | undefined;
  const a = first === undefined ? 0 : Math.floor(first / n);
  return { open: edges.size, at: first === undefined ? null : [x[3 * a], x[3 * a + 1], x[3 * a + 2]], volume: vol, area, triangles: t.length / 3, c: c.map((v, k) => (vol ? v / vol : 0) + o[k]) as Vec3, box: [lo, hi] };
}

export type Grown = { vertices: Float32Array; /** pořadí rozšířených děr */ done: number[]; /** díry, které rozšířit nešlo */ left: number[] };
/** rozšíří díry o `add` na průměru: body stěny díry se posunou od osy, síť zůstane stejně spojená */
export function widen(vertices: Float32Array, triangles: Uint32Array, groups: Int32Array, holes: readonly Hole[], add: number): Grown {
  const q = (i: number) => `${Math.round(vertices[3 * i] * 1e4)},${Math.round(vertices[3 * i + 1] * 1e4)},${Math.round(vertices[3 * i + 2] * 1e4)}`;
  const of = new Map<number, number[]>();
  for (let g = 0; g < groups.length; g += 3) for (let i = groups[g]; i < groups[g] + groups[g + 1]; i++) (of.get(groups[g + 2]) ?? of.set(groups[g + 2], []).get(groups[g + 2])!).push(triangles[i]);
  const move = new Map<string, { h: number; d: Vec3 }>();
  const spoilt = new Set<number>();
  holes.forEach((h, k) => {
    if (h.span < 359) return void spoilt.add(k); // jen část válce – není to celá díra
    for (const f of h.faces) for (const i of of.get(f - 1) ?? []) {
      const key = q(i);
      const old = move.get(key);
      if (old && old.h !== k) {
        spoilt.add(k).add(old.h);
        continue;
      }
      const p = [0, 1, 2].map((c) => vertices[3 * i + c] - h.from[c]);
      const s = p[0] * h.axis[0] + p[1] * h.axis[1] + p[2] * h.axis[2];
      const r = p.map((v, c) => v - s * h.axis[c]);
      const l = Math.hypot(...r);
      if (Math.abs(l - h.radius) > 0.02 * h.radius + 0.05) spoilt.add(k);
      else move.set(key, { h: k, d: r.map((v) => (v / l) * (add / 2)) as Vec3 });
    }
  });
  const out = vertices.slice();
  const used = new Set<number>();
  for (let i = 0; i < vertices.length / 3; i++) {
    const m = move.get(q(i));
    if (!m || spoilt.has(m.h)) continue;
    used.add(m.h);
    for (let c = 0; c < 3; c++) out[3 * i + c] += m.d[c];
  }
  return { vertices: out, done: [...used].sort((a, b) => a - b), left: holes.flatMap((_, k) => (used.has(k) ? [] : [k])) };
}
