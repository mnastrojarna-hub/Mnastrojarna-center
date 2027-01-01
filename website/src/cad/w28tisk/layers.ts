/**
 * Vlna 28, 3T28-01 – svislé sloupce materiálu nad podložkou: kde díl začíná ve vzduchu, kolik podpor unese, jak velké jsou vrstvy.
 * Rastr pohledu shora; v každém políčku jsou úseky materiálu [dole, nahoře] jako v kráječi, jen hrubší.
 */
import type { Vec3 } from "../types";
import { apply, type Mat, type Mesh } from "./solid";

export type Rules = { layer: number; /** ° od vodorovné */ angle: number; bridge: number; supports: boolean };
/** stav spodní stěny: na podložce, bez podpory, most, podpora */
export const FREE = 0, BED = 1, BRIDGE = 2, HELD = 3;
export type Cells = { h: number; nx: number; ny: number; x0: number; y0: number; /** začátek úseků políčka */ start: Int32Array; lo: Float32Array; hi: Float32Array; kind: Uint8Array };
export type Layers = {
  size: Vec3; height: number;
  /** opřená plocha mm² */ contact: number;
  /** objem materiálu z rastru mm³ – kontrola, že rastr díl vidí správně */ volume: number;
  /** objem, který zaberou podpory, a jeho část opřená o díl mm³ */ support: number; onPart: number;
  /** plocha pod podporou a přemostěná mm² */ held: number; bridged: number;
  /** plocha vrstev po výšce (50 řezů) a největší */ section: number[]; widest: number;
  /** podíl obsazených políček, kde úseky nesedí (otevřená nebo protnutá síť) */ broken: number;
  cells: Cells;
};
export type Placed = { p: Float64Array; /** nejmenší x, y, z před posunem do kladných souřadnic */ shift: Vec3; size: Vec3 };
/** otočí díl a položí ho na podložku do kladného rohu */
export function place(m: Mesh, r: Mat): Placed {
  const p = new Float64Array(m.x.length);
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) {
    const q = apply(r, m.x, i);
    for (let k = 0; k < 3; k++) {
      p[i + k] = q[k];
      lo[k] = Math.min(lo[k], q[k]);
      hi[k] = Math.max(hi[k], q[k]);
    }
  }
  for (let i = 0; i < p.length; i++) p[i] -= lo[i % 3];
  return { p, shift: lo, size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]] };
}
/** sklon stěny od vodorovné ve °; kladný = stěna kouká dolů, záporný = nahoru */
export function slope(p: ArrayLike<number>, a: number, b: number, c: number): number {
  const [ux, uy, uz] = [p[3 * b] - p[3 * a], p[3 * b + 1] - p[3 * a + 1], p[3 * b + 2] - p[3 * a + 2]];
  const [vx, vy, vz] = [p[3 * c] - p[3 * a], p[3 * c + 1] - p[3 * a + 1], p[3 * c + 2] - p[3 * a + 2]];
  const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const s = (Math.acos(Math.min(1, Math.abs(nz) / (Math.hypot(nx, ny, nz) || 1))) * 180) / Math.PI;
  return nz < 0 ? s || 1e-9 : -(s || 1e-9);
}
/** rezerva na zaokrouhlení: stěna přesně na mezi ještě vyjde */
export const SLACK = 0.5;

export function layers(q: Placed, t: Uint32Array, rules: Rules, n: number): Layers {
  const { p, size } = q;
  const h = Math.max(size[0], size[1]) / n;
  const nx = Math.max(1, Math.ceil(size[0] / h));
  const ny = Math.max(1, Math.ceil(size[1] / h));
  // střed políček mírně mimo osy dílu, ať paprsek netrefuje hrany sítě
  const [x0, y0] = [(size[0] - nx * h) / 2 + 0.0137 * h, (size[1] - ny * h) / 2 - 0.0091 * h];
  const count = new Int32Array(nx * ny + 1);
  let hits = 0;
  let cap = 1 << 16;
  let [cell, z, tri] = [new Int32Array(cap), new Float32Array(cap), new Int32Array(cap)];
  const flat = new Uint8Array(t.length / 3); // 0 svislý, 1 dolů, 2 nahoru
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [3 * t[i], 3 * t[i + 1], 3 * t[i + 2]];
    const [ax, ay, bx, by, cx, cy] = [p[a], p[a + 1], p[b], p[b + 1], p[c], p[c + 1]];
    const d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!(Math.abs(d) > 1e-12)) continue;
    flat[i / 3] = d < 0 ? 1 : 2;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / h - 0.5));
    const i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / h - 0.5));
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) / h - 0.5));
    const j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - y0) / h - 0.5));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
      const [x, y] = [x0 + (k + 0.5) * h, y0 + (j + 0.5) * h];
      const u = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / d;
      const v = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / d;
      const w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      if (hits === cap) {
        cap *= 2;
        const [c2, z2, t2] = [new Int32Array(cap), new Float32Array(cap), new Int32Array(cap)];
        c2.set(cell); z2.set(z); t2.set(tri);
        [cell, z, tri] = [c2, z2, t2];
      }
      cell[hits] = j * nx + k;
      z[hits] = u * p[a + 2] + v * p[b + 2] + w * p[c + 2];
      tri[hits++] = i / 3;
      count[j * nx + k + 1]++;
    }
  }
  for (let i = 1; i < count.length; i++) count[i] += count[i - 1];
  const order = new Int32Array(hits);
  const at = count.slice();
  for (let i = 0; i < hits; i++) order[at[cell[i]]++] = i;
  const start = new Int32Array(nx * ny + 1);
  const [lo, hi, down]: [number[], number[], number[]] = [[], [], []];
  let broken = 0;
  let used = 0;
  for (let c = 0; c < nx * ny; c++) {
    const s = Array.from(order.subarray(count[c], count[c + 1])).sort((a, b) => z[a] - z[b] || flat[tri[a]] - flat[tri[b]]);
    if (s.length) used++;
    let w = 0;
    let bad = false;
    for (const i of s) {
      if (flat[tri[i]] === 1) {
        if (w++ === 0) {
          lo.push(z[i]);
          down.push(tri[i]);
        }
      } else if (--w === 0) hi.push(z[i]);
      if (w < 0) {
        bad = true;
        w = 0;
      }
    }
    if (w > 0) {
      bad = true;
      hi.push(s.length ? z[s[s.length - 1]] : 0);
    }
    if (bad) broken++;
    hi.length = lo.length;
    start[c + 1] = lo.length;
  }
  const cells: Cells = { h, nx, ny, x0, y0, start, lo: Float32Array.from(lo), hi: Float32Array.from(hi), kind: new Uint8Array(lo.length) };
  const filled = (i: number, j: number, zz: number): boolean => {
    if (i < 0 || j < 0 || i >= nx || j >= ny) return false;
    const c = j * nx + i;
    for (let k = start[c]; k < start[c + 1]; k++) if (cells.lo[k] <= zz && cells.hi[k] >= zz) return true;
    return false;
  };
  const reach = Math.floor(rules.bridge / h);
  /** vzdálenost k materiálu na obou stranách ve výšce těsně pod stěnou */
  const spans = (i: number, j: number, zz: number): boolean => {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      let sum = 0;
      for (const s of [1, -1]) {
        let k = 1;
        while (k <= reach + 1 && !filled(i + s * k * dx, j + s * k * dy, zz)) k++;
        sum += k;
      }
      if (sum - 1 <= Math.max(1, reach)) return true;
    }
    return false;
  };
  const A = h * h;
  const slopes = new Float32Array(t.length / 3).fill(NaN);
  const L: Omit<Layers, "cells" | "section" | "widest"> = { size, height: size[2], contact: 0, volume: 0, support: 0, onPart: 0, held: 0, bridged: 0, broken: used ? broken / used : 1 };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = j * nx + i;
    for (let k = start[c]; k < start[c + 1]; k++) {
      const z0 = cells.lo[k];
      L.volume += A * (cells.hi[k] - z0);
      if (z0 < rules.layer) {
        cells.kind[k] = BED;
        L.contact += A;
        continue;
      }
      const f = down[k];
      if (Number.isNaN(slopes[f])) slopes[f] = Math.abs(slope(p, t[3 * f], t[3 * f + 1], t[3 * f + 2]));
      const under = k > start[c] ? cells.hi[k - 1] : 0;
      if (!rules.supports || slopes[f] >= rules.angle - SLACK || z0 - under <= rules.layer) continue;
      if (rules.bridge > 0 && spans(i, j, z0 - rules.layer / 2)) {
        cells.kind[k] = BRIDGE;
        L.bridged += A;
        continue;
      }
      cells.kind[k] = HELD;
      L.held += A;
      L.support += A * (z0 - under);
      if (under > 0) L.onPart += A * (z0 - under);
    }
  }
  const N = 50;
  const section = new Array<number>(N).fill(0);
  for (let k = 0; k < cells.lo.length; k++) {
    const a = Math.max(0, Math.ceil((cells.lo[k] / size[2]) * N - 0.5));
    const b = Math.min(N - 1, Math.floor((cells.hi[k] / size[2]) * N - 0.5));
    for (let s = a; s <= b; s++) section[s] += A;
  }
  return { ...L, section, widest: Math.max(...section), cells };
}
/** co se děje se spodní stěnou v bodě dílu na podložce */
export function kindAt(c: Cells, x: number, y: number, z: number): number {
  const i = Math.max(0, Math.min(c.nx - 1, Math.floor((x - c.x0) / c.h)));
  const j = Math.max(0, Math.min(c.ny - 1, Math.floor((y - c.y0) / c.h)));
  let [best, kind] = [Infinity, FREE];
  // políčko přesně pod bodem nemusí spodní stěnu vidět (bod na okraji), proto i sousedé
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (i + di < 0 || j + dj < 0 || i + di >= c.nx || j + dj >= c.ny) continue;
    const q = (j + dj) * c.nx + i + di;
    for (let k = c.start[q]; k < c.start[q + 1]; k++) {
      const d = Math.abs(c.lo[k] - z) + 0.2 * c.h * (Math.abs(di) + Math.abs(dj));
      if (d < best) [best, kind] = [d, c.kind[k]];
    }
  }
  return best <= 2.5 * c.h ? kind : FREE;
}
export type Tip = { p: Vec3; /** délka hrany, která ve vzduchu začíná celá; 0 = hrot */ len: number };
/**
 * Hroty a hrany, které začínají ve vzduchu: vrchol bez nižšího souseda, všechny stěny u něj koukají dolů nebo jsou svislé.
 * Stěny plošší než `angle` řeší podpory pod plochou, tady jde o strmé hroty, které by sklon sám pustil.
 */
export function tips(p: ArrayLike<number>, t: Uint32Array, layer: number, angle: number): Tip[] {
  const no = new Uint8Array(p.length / 3); // 1 = není to začátek, 2 = má stěnu dolů
  for (let i = 0; i < t.length; i += 3) {
    const s = slope(p, t[i], t[i + 1], t[i + 2]);
    for (let k = 0; k < 3; k++) {
      const a = t[i + k];
      const z = p[3 * a + 2];
      if (z < layer || (s < 0 && s > -89.9) || (s > 0 && s < angle - SLACK)) no[a] |= 1;
      if (s > 0 && s < 89.9) no[a] |= 2;
      for (let m = 1; m < 3; m++) if (p[3 * t[i + ((k + m) % 3)] + 2] < z - 1e-5) no[a] |= 1;
    }
  }
  const at = (a: number): Vec3 => [p[3 * a], p[3 * a + 1], p[3 * a + 2]];
  const out: Tip[] = [];
  const inEdge = new Set<number>();
  for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) {
    const [a, b] = [t[i + k], t[i + ((k + 1) % 3)]];
    if (a >= b || no[a] !== 2 || no[b] !== 2) continue;
    const [u, v] = [at(a), at(b)];
    inEdge.add(a).add(b);
    out.push({ p: u.map((x, q) => (x + v[q]) / 2) as Vec3, len: Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) });
  }
  for (let a = 0; a < no.length; a++) if (no[a] === 2 && !inEdge.has(a)) out.push({ p: at(a), len: 0 });
  return out;
}
/** podpora hrotu nebo hrany: sloupek Ø 2 mm, pod hranou stěna 2 mm */
export const tipVolume = (q: Tip): number => q.p[2] * (Math.PI + 2 * q.len);
