/**
 * MO28-06: rotující díl jako výsek. Disk s drážkami nebo dírami kolem dokola je souměrný – stačí spočítat půlku jedné rozteče
 * mezi dvěma rovinami souměrnosti. Souměrnost se pozná z těžišť a velikostí ploch dílu; volající ji ověří objemem výseku.
 */
import type { Surface, V3 } from "./mesh";

export type Sector = {
  /** kolikrát se výsek i se svým zrcadlem opakuje kolem osy; výsek je 1/(2n) dílu */
  n: number;
  /** úhel první roviny výseku od směru `e1` [rad]; druhá je o π/n dál */
  a0: number;
  e1: V3;
  e2: V3;
  /** nejmenší a největší poloměr dílu, rozsah podél osy (od bodu osy) */
  r0: number;
  r1: number;
  z0: number;
  z1: number;
  /** skupina stejných ploch kolem osy u každé plochy; −1 = plocha sama souměrná (střed na ose) */
  group: Int32Array;
  /** úhel těžiště plochy kolem osy od `e1` */
  at: Float64Array;
};

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const TAU = 2 * Math.PI;
const wrap = (a: number, period: number) => ((a % period) + period) % period;

/** vzdálenost bodu osy od trojúhelníku v rovině kolmé k ose */
function nearAxis(q: readonly (readonly [number, number])[]): number {
  let best = Infinity;
  let inside = true;
  let sign = 0;
  for (let k = 0; k < 3; k++) {
    const [a, b] = [q[k], q[(k + 1) % 3]];
    const d = [b[0] - a[0], b[1] - a[1]];
    const l = d[0] ** 2 + d[1] ** 2;
    const t = l ? Math.max(0, Math.min(1, -(a[0] * d[0] + a[1] * d[1]) / l)) : 0;
    best = Math.min(best, Math.hypot(a[0] + t * d[0], a[1] + t * d[1]));
    const c = Math.sign(a[0] * b[1] - a[1] * b[0]);
    if (!c || (sign && c !== sign)) inside = false;
    sign = c;
  }
  return inside ? 0 : best;
}

/** největší souměrnost dílu kolem osy; null = díl není kolem osy souměrný (nebo nemá roviny zrcadlení) */
export function symmetryOf(s: Surface, p: V3, d: V3): Sector | null {
  const e1: V3 = Math.abs(d[0]) < 0.9 ? cross(d, cross([1, 0, 0], d)) : cross(d, cross([0, 1, 0], d));
  const l = Math.hypot(...e1);
  e1.forEach((c, k) => (e1[k] = c / l));
  const e2 = cross(d, e1);
  const count = s.f.length ? Math.max(...Array.from(new Set(Array.from(s.f)))) + 1 : 0;
  // těžiště a obsah ploch
  const sum = new Float64Array(4 * count);
  let [r0, r1, z0, z1] = [Infinity, 0, Infinity, -Infinity];
  for (let i = 0; i < s.f.length; i++) {
    const P = [0, 1, 2].map((k) => [0, 1, 2].map((c) => s.v[3 * s.t[3 * i + k] + c] - p[c]) as V3);
    const q = P.map((v) => [dot(v, e1), dot(v, e2)] as const);
    r0 = Math.min(r0, nearAxis(q));
    for (const v of q) r1 = Math.max(r1, Math.hypot(v[0], v[1]));
    for (const v of P) [z0, z1] = [Math.min(z0, dot(v, d)), Math.max(z1, dot(v, d))];
    const [a, b] = [1, 2].map((k) => P[k].map((c, j) => c - P[0][j]) as V3);
    const area = Math.hypot(...cross(a, b)) / 2;
    const o = 4 * s.f[i];
    if (o < 0) return null;
    sum[o] += area;
    for (let k = 0; k < 3; k++) sum[o + 1 + k] += (area * (P[0][k] + P[1][k] + P[2][k])) / 3;
  }
  const tol = 1.5e-3 * r1;
  const group = new Int32Array(count).fill(-1);
  const at = new Float64Array(count);
  const groups: { r: number; z: number; a: number; at: number[] }[] = [];
  for (let f = 0; f < count; f++) {
    const a = sum[4 * f];
    if (!a) continue;
    const c = [1, 2, 3].map((k) => sum[4 * f + k] / a) as V3;
    const [x, y, z] = [dot(c, e1), dot(c, e2), dot(c, d)];
    const r = Math.hypot(x, y);
    if (r < tol) continue;
    let g = groups.findIndex((q) => Math.abs(q.r - r) < tol && Math.abs(q.z - z) < tol && Math.abs(q.a / a - 1) < 0.01);
    if (g < 0) g = groups.push({ r, z, a, at: [] }) - 1;
    groups[g].at.push((at[f] = Math.atan2(y, x)));
    group[f] = g;
  }
  const n = groups.reduce((m, g) => gcd(m, g.at.length), 0);
  const base = { e1, e2, r0, r1, z0, z1, group, at };
  if (!groups.length) return { n: 0, a0: 0, ...base };
  if (n < 2) return null;
  const T = TAU / n;
  const has = (g: (typeof groups)[number], a: number) => g.at.some((b) => Math.abs(wrap(a - b + Math.PI, TAU) - Math.PI) * g.r < 2 * tol);
  if (!groups.every((g) => g.at.every((a) => has(g, a + T)))) return null;
  // rovina zrcadlení leží uprostřed mezi dvěma plochami téže skupiny
  const g0 = groups.reduce((m, g) => (g.at.length < m.at.length ? g : m));
  for (const b of g0.at) {
    const a0 = wrap((g0.at[0] + b) / 2, T / 2);
    if (groups.every((g) => g.at.every((a) => has(g, 2 * a0 - a)))) return { n, a0, ...base };
  }
  return null;
}

/**
 * Na kolik výseků díl rozdělit a s jak velkým prvkem: vybere se nejmenší síť. Prvek nesmí být u díry širší než výsek; pravý úhel
 * (n = 2) jde vždy, i u dílu plného až k ose. `h` = velikost prvku pro daný počet, `volume` = objem celého dílu.
 */
export function pickCount(s: Sector, volume: number, h: (n: number) => number): { n: number; h: number } | null {
  const all = s.n ? Array.from({ length: s.n }, (_, i) => i + 1).filter((k) => k > 1 && s.n % k === 0) : [2, 3, 4, 6, 9, 12, 18];
  let best: { n: number; h: number; nodes: number } | null = null;
  for (const n of all) {
    const e = n === 2 ? h(n) : Math.min(h(n), (s.r0 * Math.PI) / n);
    const nodes = e > 0 ? (8 * volume) / n / e ** 3 : Infinity;
    if (!best || nodes < best.nodes) best = { n, h: e, nodes };
  }
  return best;
}

/** je zadání souměrné? plocha ze skupiny stejných ploch smí být zadaná jen s celou skupinou */
export function symmetricFaces(s: Sector, faces: readonly number[]): boolean {
  const has = new Set(faces);
  return faces.every((f) => s.group[f] < 0 || s.group.every((g, k) => g !== s.group[f] || has.has(k)));
}

/** normály rovin řezu */
export const cutNormals = (s: Sector, n: number): V3[] => [s.a0, s.a0 + Math.PI / n].map((a) => s.e1.map((c, k) => -Math.sin(a) * c + Math.cos(a) * s.e2[k]) as V3);

/** plochy výseku pojmenované podle ploch celého dílu; roviny řezu dostanou čísla `cuts` a `cuts + 1` */
export function nameFaces(part: Surface, whole: Surface, s: Sector, n: number, p: V3, d: V3, cuts: number): void {
  const f = part.f as Int32Array;
  const at = (q: Surface, i: number): V3[] => [0, 1, 2].map((k) => [0, 1, 2].map((c) => q.v[3 * q.t[3 * i + k] + c]) as V3);
  const mid = (P: V3[]): V3 => [0, 1, 2].map((c) => (P[0][c] + P[1][c] + P[2][c]) / 3) as V3;
  const area = (P: V3[]) => Math.hypot(...cross(P[1].map((c, k) => c - P[0][k]) as V3, P[2].map((c, k) => c - P[0][k]) as V3));
  const normal = cutNormals(s, n);
  const tris = new Map<number, number[]>();
  for (let i = 0; i < f.length; i++) tris.set(f[i], [...(tris.get(f[i]) ?? []), i]);
  const names = new Map<number, number>();
  for (const [face, list] of tris) {
    const cut = normal.findIndex((v) => list.every((i) => at(part, i).every((q) => Math.abs(dot(q.map((c, k) => c - p[k]) as V3, v)) < 1e-4 * s.r1)));
    if (cut >= 0) {
      names.set(face, cuts + cut);
      continue;
    }
    const m = mid(at(part, list.reduce((a, b) => (area(at(part, b)) > area(at(part, a)) ? b : a))));
    let [best, name] = [Infinity, -1];
    for (let i = 0; i < whole.f.length; i++) {
      const q = triDist(at(whole, i), m);
      if (q < best) [best, name] = [q, whole.f[i]];
    }
    names.set(face, name);
  }
  for (let i = 0; i < f.length; i++) f[i] = names.get(f[i])!;
}

/** vzdálenost bodu od trojúhelníku */
function triDist(T: V3[], q: V3): number {
  const [a, b] = [1, 2].map((k) => T[k].map((c, j) => c - T[0][j]) as V3);
  const n = cross(a, b);
  const l = Math.hypot(...n);
  const w = q.map((c, k) => c - T[0][k]) as V3;
  if (l > 0) {
    const [u, v] = [dot(cross(w, b), n) / (l * l), dot(cross(a, w), n) / (l * l)];
    if (u >= 0 && v >= 0 && u + v <= 1) return Math.abs(dot(w, n)) / l;
  }
  let best = Infinity;
  for (let k = 0; k < 3; k++) {
    const e = T[(k + 1) % 3].map((c, j) => c - T[k][j]) as V3;
    const o = q.map((c, j) => c - T[k][j]) as V3;
    const t = Math.max(0, Math.min(1, dot(o, e) / (dot(e, e) || 1)));
    best = Math.min(best, Math.hypot(...o.map((c, j) => c - t * e[j])));
  }
  return best;
}
