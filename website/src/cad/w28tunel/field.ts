/** Vlna 28, SI28-13 – pole kolem dílu pro oko: hodnota v bodě, proudnice, řez rychlostí. Pracuje nad `Field` (souřadnice proudu). */
import { bandOf, BANDS } from "../w28pevnost/picture";
import type { Field, TunnelOut, V3 } from "./job";

/** u, v, w (násobky rychlosti proudu) a cp v bodě; null = mimo pole nebo v tělese */
export function valueAt(f: Field, x: number, y: number, z: number): [number, number, number, number] | null {
  const a = (x - f.o[0]) / f.h;
  const b = (y - f.o[1]) / f.h;
  const c = (z - f.o[2]) / f.h;
  const [i, j, k] = [Math.floor(a), Math.floor(b), Math.floor(c)];
  if (i < 0 || j < 0 || k < 0 || i >= f.n[0] - 1 || j >= f.n[1] - 1 || k >= f.n[2] - 1) return null;
  const [p, q, r] = [a - i, b - j, c - k];
  const o: [number, number, number, number] = [0, 0, 0, 0];
  let w = 0;
  for (let e = 0; e < 8; e++) {
    const id = 4 * (i + (e & 1) + f.n[0] * (j + ((e >> 1) & 1) + f.n[1] * (k + (e >> 2))));
    if (Number.isNaN(f.v[id])) continue;
    const t = (e & 1 ? p : 1 - p) * ((e >> 1) & 1 ? q : 1 - q) * (e >> 2 ? r : 1 - r);
    w += t;
    for (let m = 0; m < 4; m++) o[m] += t * f.v[id + m];
  }
  if (w < 0.5) return null;
  o[3] /= w;
  return o;
}
/** bod proudu → bod modelu a zpět */
export const toModel = (axes: TunnelOut["axes"], p: ArrayLike<number>): V3 => [0, 1, 2].map((c) => p[0] * axes[0][c] + p[1] * axes[1][c] + p[2] * axes[2][c]) as V3;
export const toFlow = (axes: TunnelOut["axes"], p: ArrayLike<number>): V3 => axes.map((a) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2]) as V3;

/** proudnice: body v souřadnicích proudu, rychlost (násobek proudu) a čas průchodu [mm dráhy proudu] */
export type Stream = { p: Float32Array; s: Float32Array; t: Float32Array };

function trace(f: Field, at: V3, dir: 1 | -1, most: number): { p: V3[]; s: number[]; dt: number[] } {
  const p: V3[] = [];
  const s: number[] = [];
  const dt: number[] = [];
  let x = at;
  const step = 0.6 * f.h;
  for (let k = 0; k < most; k++) {
    const a = valueAt(f, ...x);
    if (!a) break;
    const va = Math.hypot(a[0], a[1], a[2]);
    if (va < 0.01) break;
    const h = (dir * step) / va;
    const b = valueAt(f, x[0] + 0.5 * h * a[0], x[1] + 0.5 * h * a[1], x[2] + 0.5 * h * a[2]);
    if (!b) break;
    p.push(x);
    s.push(va);
    dt.push(step / va);
    x = [x[0] + h * b[0], x[1] + h * b[1], x[2] + h * b[2]];
  }
  return { p, s, dt };
}
const pack = (p: { p: V3[]; s: number[]; dt: number[] }): Stream | null => {
  if (p.p.length < 8) return null;
  const t = new Float32Array(p.p.length);
  for (let i = 1; i < t.length; i++) t[i] = t[i - 1] + p.dt[i - 1];
  return { p: Float32Array.from(p.p.flat()), s: Float32Array.from(p.s), t };
};
/** proudnice ze zadaných bodů po proudu; bod ve stěně se vynechá */
export const streamsFrom = (f: Field, seeds: readonly V3[], most = 4000): Stream[] => seeds.flatMap((at) => pack(trace(f, at, 1, most)) ?? []);
/** proudnice z rastru před dílem a několik z úplavu; `box` = obálka dílu v souřadnicích proudu */
export function streams(f: Field, box: { lo: V3; hi: V3 }, count: number): Stream[] {
  const out: Stream[] = [];
  const add = (parts: { p: V3[]; s: number[]; dt: number[] }) => {
    const s = pack(parts);
    if (s) out.push(s);
  };
  const [w, h] = [box.hi[1] - box.lo[1], box.hi[2] - box.lo[2]];
  const size = Math.max(w, h);
  const [W, H] = [w + 0.7 * size, h + 0.7 * size];
  const ny = Math.max(3, Math.round(Math.sqrt((count * W) / H)));
  const nz = Math.max(3, Math.round(count / ny));
  const [cy, cz] = [(box.lo[1] + box.hi[1]) / 2, (box.lo[2] + box.hi[2]) / 2];
  const x0 = f.o[0] + 0.01 * f.h;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < ny; i++) add(trace(f, [x0, cy + W * ((i + 0.5) / ny - 0.5) + 1e-3 * size, cz + H * ((j + 0.5) / nz - 0.5) + 2e-3 * size], 1, 900));
  // úplav: zpětné víry za dílem by z rastru před ním vidět nebyly
  for (let k = 0; k < Math.round(count / 6); k++) {
    const a = 2.4 * k;
    const r = 0.35 * Math.sqrt((k + 0.5) / (count / 6));
    const at: V3 = [box.hi[0] + 0.25 * size, cy + w * r * Math.cos(a), cz + h * r * Math.sin(a)];
    const back = trace(f, at, -1, 150);
    const on = trace(f, at, 1, 300);
    add({ p: [...back.p.reverse(), ...on.p.slice(1)], s: [...back.s.reverse(), ...on.s.slice(1)], dt: [...back.dt.reverse(), ...on.dt.slice(1)] });
  }
  return out;
}
export type SliceWay = "side" | "top" | "front";
/** která osa je kolmá na řez: svislý podél proudu, vodorovný podél proudu, napříč proudem */
export const NORMAL: Record<SliceWay, 0 | 1 | 2> = { side: 1, top: 2, front: 0 };
export const sliceRange = (f: Field, way: SliceWay): [number, number] => [f.o[NORMAL[way]], f.o[NORMAL[way]] + (f.n[NORMAL[way]] - 1) * f.h];
/** řez rychlostí jako obarvená síť (souřadnice proudu); v tělese díra */
export function slice(f: Field, way: SliceWay, at: number, top: number): { x: Float32Array; t: Uint32Array; c: Float32Array } {
  const k = NORMAL[way];
  const [a, b] = [(k + 1) % 3, (k + 2) % 3];
  const [na, nb] = [2 * f.n[a] - 3, 2 * f.n[b] - 3];
  const x = new Float32Array(3 * na * nb);
  const c = new Float32Array(3 * na * nb);
  const on = new Uint8Array(na * nb);
  for (let j = 0; j < nb; j++)
    for (let i = 0; i < na; i++) {
      const id = j * na + i;
      const p: V3 = [0, 0, 0];
      p[k] = at;
      p[a] = f.o[a] + (i / 2 + 0.01) * f.h;
      p[b] = f.o[b] + (j / 2 + 0.01) * f.h;
      x.set(p, 3 * id);
      const v = valueAt(f, ...p);
      if (!v) continue;
      on[id] = 1;
      c.set(BANDS[bandOf(Math.hypot(v[0], v[1], v[2]), top)].map((q) => q / 255), 3 * id);
    }
  const t: number[] = [];
  for (let j = 0; j < nb - 1; j++)
    for (let i = 0; i < na - 1; i++) {
      const id = j * na + i;
      if (on[id] && on[id + 1] && on[id + na] && on[id + na + 1]) t.push(id, id + 1, id + na, id + 1, id + na + 1, id + na);
    }
  return { x, t: Uint32Array.from(t), c };
}
/** místo částice na proudnici v čase `t` */
export function along(s: Stream, t: number, o: Float32Array, at: number): void {
  let [a, b] = [0, s.t.length - 1];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (s.t[m] <= t) a = m;
    else b = m;
  }
  const k = Math.min(1, Math.max(0, (t - s.t[a]) / (s.t[b] - s.t[a] || 1)));
  for (let c = 0; c < 3; c++) o[at + c] = s.p[3 * a + c] + k * (s.p[3 * b + c] - s.p[3 * a + c]);
}
