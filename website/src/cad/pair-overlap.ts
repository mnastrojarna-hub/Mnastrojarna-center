/**
 * Kontrolní odhad průniku dvou dílů ze sítí (vlna 25, A12): přesný průnik jádra (BRepAlgoAPI_Common) u některých dvojic s
 * plochami volného tvaru vrátí PRÁZDNÝ výsledek, přestože se tělesa objemově protínají (sonda na diagnostickém vstupu: lopatka
 * šablonovaná z 23 průřezů × rotační náboj – Common 0 mm³ v obou pořadích i s tolerancí, zatímco rozdíl a sjednocení ukazují
 * překryv ~6 360 mm³). Kontrola kolizí pak hlásila 0 kolizí. Když jádro vrátí prázdný průnik u dvojice, jejíž obálky se
 * překrývají a hrubá fáze je neoddělila, odhadne se průnik ze sítí obou dílů:
 *  - paprsky rovnoběžné s osou Z na mřížce v překryvu obálek (posunuté o neceločíselné zlomky buňky, aby netrefovaly hrany);
 *    každý paprsek dá úseky uvnitř A a uvnitř B (sudý počet průsečíků se sítí; lichý = paprsek se nepočítá) a jejich průnik;
 *  - úsek se počítá jen, je-li delší než mez `thr` = 2 × (mez odchylky sítě A + B) – dotyk ploch nebo tenký plátek v mezích
 *    nepřesnosti sítí průnik nedá;
 *  - střed každého takového úseku se potvrdí paprsky v ose X a Y: bod musí ležet v úseku uvnitř obou sítí delším než `thr`
 *    i v těchto směrech (svislé stěny v dotyku dají dlouhý úsek v Z, ale v X jen šířku pásma odchylky → zamítnuto).
 * Sítě se kvůli ceně (síť pružiny i sekundy) nepočítají u každého dotyku: odhad běží, když jsou sítě obou dílů už v mezipaměti
 * hrubé fáze, nebo když průnik podezírá kontrola rozdílem – objem A minus objem (A − B) nad 0,1 % objemu menšího dílu (na
 * diagnostickém vstupu ~6 360 mm³ při prázdném Common); u dotyku (pružina mezi deskami: 0,96 mm³) se sítě nepočítají.
 * Mez: minutý průnik pod 0,1 % menšího dílu bez sítí v mezipaměti se tak neodhalí.
 * Výsledek je ODHAD (součet potvrzených úseků × plocha buňky) – dvojice se hlásí jako nevyhodnotitelná s tímto objemem, ne jako
 * přesně změřená kolize. Bez potvrzeného úseku null (průnik jádra 0 platí).
 */
import { insideBoth } from "./w28rychlost/inside-both";
import { volumeChange } from "./w28rychlost/volume-change";
import { splineMass } from "./w28motor/spline-mass";
import * as r from "replicad";
import { pairHasFree, pairMeshes } from "./pair-gap";
import type { PairMesh, RelM, Vec3 } from "./pair-mesh";
import { noteBug } from "./w28hlaseni/quiet";

/** nejvýš tolik paprsků mřížky v ose Z */
const MAX_RAYS = 160 * 160;
/** potvrzených úseků nejméně (jeden osamocený paprsek může trefit nepřesnost sítě) */
const MIN_HITS = 3;

export type MeshOverlap = {
  /** středy nejhlubších potvrzených úseků (souřadnice A), nejvýš 12 */
  deep: Vec3[];
  /** odhad objemu průniku [mm³] (souřadnice A) */
  volume: number;
  /** těžiště potvrzených úseků (souřadnice A) */
  at: Vec3;
  /** obálka potvrzených úseků (souřadnice A) */
  box: [Vec3, Vec3];
  /** největší délka potvrzeného úseku [mm] */
  depth: number;
  /** paprsků v Z / potvrzených úseků */
  rays: number;
  hits: number;
  /** mez délky úseku [mm] */
  thr: number;
};

/** krajní souřadnice sítě B v osách A (`m`: R po řádcích m[0..8], posun m[9..11]) – přesně, prochází se jen slibné větve stromu */
export function movedBox(B: PairMesh, m: RelM): [Vec3, Vec3] {
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  if (!B.nodes) return [lo, hi];
  for (let k = 0; k < 3; k++) {
    const r = [m[k * 3], m[k * 3 + 1], m[k * 3 + 2]];
    for (const sign of [1, -1]) {
      let best = -Infinity;
      const bound = (n: number) => r.reduce((s, v, i) => s + (sign * v > 0 ? sign * v * B.hi[n * 3 + i] : sign * v * B.lo[n * 3 + i]), 0);
      const stack = [0];
      while (stack.length) {
        const n = stack.pop()!;
        if (bound(n) <= best) continue;
        if (B.left[n] >= 0) {
          const [p, q] = [B.left[n], B.right[n]];
          if (bound(p) > bound(q)) stack.push(q, p);
          else stack.push(p, q);
          continue;
        }
        for (let t = B.start[n] * 3; t < (B.start[n] + B.count[n]) * 3; t++) {
          const v = B.tri[t] * 3;
          best = Math.max(best, sign * (r[0] * B.pos[v] + r[1] * B.pos[v + 1] + r[2] * B.pos[v + 2]));
        }
      }
      if (sign > 0) hi[k] = best + m[9 + k];
      else lo[k] = -best + m[9 + k];
    }
  }
  return [lo, hi];
}

const SAME: RelM = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

/**
 * Trojúhelníky sítě (v poloze `m`), jejichž obálka v X a Y zasahuje do okna – jen ty protnou paprsky mřížky. U lopatky ve velké
 * skříni zbude ze stovek tisíc trojúhelníků pár set (VE28-09); dřív se kvůli každé lopatce přepočítala celá skříň.
 */
function windowed(M: PairMesh, m: RelM, x0: number, x1: number, y0: number, y1: number): { pos: Float64Array; tri: Uint32Array } {
  const pos: number[] = [];
  const stack = M.nodes ? [0] : [];
  while (stack.length) {
    const n = stack.pop()!;
    let out = false;
    for (let k = 0; k < 2 && !out; k++) {
      let c = m[9 + k];
      let h = 0;
      for (let i = 0; i < 3; i++) {
        c += (m[k * 3 + i] * (M.lo[n * 3 + i] + M.hi[n * 3 + i])) / 2;
        h += (Math.abs(m[k * 3 + i]) * (M.hi[n * 3 + i] - M.lo[n * 3 + i])) / 2;
      }
      h += 1e-9 * (1 + Math.abs(c) + h);
      out = k ? c - h > y1 || c + h < y0 : c - h > x1 || c + h < x0;
    }
    if (out) continue;
    if (M.left[n] >= 0) {
      stack.push(M.left[n], M.right[n]);
      continue;
    }
    for (let t = M.start[n] * 3; t < (M.start[n] + M.count[n]) * 3; t++) {
      const v = M.tri[t] * 3;
      const x = M.pos[v];
      const y = M.pos[v + 1];
      const z = M.pos[v + 2];
      for (let k = 0; k < 3; k++) pos.push(m[k * 3] * x + m[k * 3 + 1] * y + m[k * 3 + 2] * z + m[9 + k]);
    }
  }
  return { pos: Float64Array.from(pos), tri: Uint32Array.from({ length: pos.length / 3 }, (_, i) => i) };
}

/** mřížka paprsků v ose Z: paprsek (i, j) je posunutý uvnitř buňky o iracionální zlomky (netrefuje hrany pravidelných sítí) */
type Rays = { x0: number; y0: number; dx: number; dy: number; nx: number; ny: number };
const rayX = (g: Rays, i: number, j: number) => g.x0 + (i + 0.5 + 0.2360679 * ((j % 7) / 7 - 0.5)) * g.dx;
const rayY = (g: Rays, i: number, j: number) => g.y0 + (j + 0.5 + 0.1415926 * ((i % 5) / 5 - 0.5)) * g.dy;
/** největší posun paprsku od středu buňky (v buňkách), s rezervou na zaokrouhlení */
const JIT = 0.13;

/**
 * Průsečíky všech paprsků mřížky se sítí (VE28-09): každý trojúhelník se jednou promítne do buněk, které zakrývá. Dřív prošel
 * každý z 25 600 paprsků strom sítě znovu – disk s lopatkami tak stál přes sekundu na dvojici. Výsledek je týž.
 * `only` = paprsky, které má smysl počítat. Vrací průsečíky paprsku seřazené; null = žádný nebo lichý počet.
 */
function gridCrossings(pos: ArrayLike<number>, tri: ArrayLike<number>, g: Rays, only?: Int32Array): { head: Int32Array; at: (cell: number) => number[] | null } {
  const head = new Int32Array(g.nx * g.ny).fill(-1);
  const next: number[] = [];
  const zs: number[] = [];
  const from = (v: number, o: number, d: number) => Math.max(0, Math.ceil((v - o) / d - 0.5 - JIT));
  const to = (v: number, o: number, d: number, n: number) => Math.min(n - 1, Math.floor((v - o) / d - 0.5 + JIT));
  for (let t = 0; t + 2 < tri.length; t += 3) {
    const a = tri[t] * 3;
    const b = tri[t + 1] * 3;
    const c = tri[t + 2] * 3;
    const ax = pos[a];
    const ay = pos[a + 1];
    const i0 = from(Math.min(ax, pos[b], pos[c]), g.x0, g.dx);
    const i1 = to(Math.max(ax, pos[b], pos[c]), g.x0, g.dx, g.nx);
    if (i0 > i1) continue;
    const j0 = from(Math.min(ay, pos[b + 1], pos[c + 1]), g.y0, g.dy);
    const j1 = to(Math.max(ay, pos[b + 1], pos[c + 1]), g.y0, g.dy, g.ny);
    if (j0 > j1) continue;
    const bx = pos[b] - ax;
    const by = pos[b + 1] - ay;
    const cx = pos[c] - ax;
    const cy = pos[c + 1] - ay;
    const det = bx * cy - by * cx;
    if (det === 0) continue; // trojúhelník rovnoběžný s paprskem
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const cell = i * g.ny + j;
        if (only && only[cell] < 0) continue;
        const px = rayX(g, i, j) - ax;
        const py = rayY(g, i, j) - ay;
        const s = (px * cy - py * cx) / det;
        const w = (bx * py - by * px) / det;
        if (s < 0 || w < 0 || s + w > 1) continue;
        next.push(head[cell]);
        head[cell] = zs.length;
        zs.push(pos[a + 2] + s * (pos[b + 2] - pos[a + 2]) + w * (pos[c + 2] - pos[a + 2]));
      }
  }
  return {
    head,
    at: (cell) => {
      const out: number[] = [];
      for (let k = head[cell]; k >= 0; k = next[k]) out.push(zs[k]);
      return !out.length || out.length % 2 ? null : out.sort((p, q) => p - q);
    },
  };
}

/**
 * Průsečíky přímky p + s·d (d jednotkový) se sítí – seřazené hodnoty s. null = lichý počet (paprsek trefil hranu / síť není uzavřená).
 */
function crossings(M: PairMesh, p: Vec3, d: Vec3): number[] | null {
  const out: number[] = [];
  const stack = M.nodes ? [0] : [];
  while (stack.length) {
    const n = stack.pop()!;
    let s0 = -Infinity;
    let s1 = Infinity;
    for (let k = 0; k < 3 && s0 <= s1; k++) {
      const lo = M.lo[n * 3 + k] - p[k];
      const hi = M.hi[n * 3 + k] - p[k];
      const pad = 1e-9 * (1 + Math.abs(lo) + Math.abs(hi));
      if (Math.abs(d[k]) < 1e-15) {
        if (lo > pad || hi < -pad) s1 = -Infinity;
        continue;
      }
      const u = (lo - pad) / d[k];
      const w = (hi + pad) / d[k];
      s0 = Math.max(s0, Math.min(u, w));
      s1 = Math.min(s1, Math.max(u, w));
    }
    if (s0 > s1) continue;
    if (M.left[n] >= 0) {
      stack.push(M.left[n], M.right[n]);
      continue;
    }
    const e = M.start[n] + M.count[n];
    for (let t = M.start[n]; t < e; t++) {
      const a = M.tri[t * 3] * 3;
      const b = M.tri[t * 3 + 1] * 3;
      const c = M.tri[t * 3 + 2] * 3;
      const bx = M.pos[b] - M.pos[a];
      const by = M.pos[b + 1] - M.pos[a + 1];
      const bz = M.pos[b + 2] - M.pos[a + 2];
      const cx = M.pos[c] - M.pos[a];
      const cy = M.pos[c + 1] - M.pos[a + 1];
      const cz = M.pos[c + 2] - M.pos[a + 2];
      const hx = d[1] * cz - d[2] * cy;
      const hy = d[2] * cx - d[0] * cz;
      const hz = d[0] * cy - d[1] * cx;
      const det = bx * hx + by * hy + bz * hz;
      if (det === 0) continue; // trojúhelník rovnoběžný s paprskem
      const px = p[0] - M.pos[a];
      const py = p[1] - M.pos[a + 1];
      const pz = p[2] - M.pos[a + 2];
      const s = (px * hx + py * hy + pz * hz) / det;
      const qx = py * bz - pz * by;
      const qy = pz * bx - px * bz;
      const qz = px * by - py * bx;
      const w = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (s < 0 || w < 0 || s + w > 1) continue;
      out.push((cx * qx + cy * qy + cz * qz) / det);
    }
  }
  return out.length % 2 ? null : out.sort((u, w) => u - w);
}

/** úsek uvnitř sítě (z dvojic průsečíků), který obsahuje `x`; null = bod venku */
function spanAt(cr: number[], x: number): [number, number] | null {
  for (let i = 0; i + 1 < cr.length; i += 2) if (cr[i] <= x && x <= cr[i + 1]) return [cr[i], cr[i + 1]];
  return null;
}

/** délka úseku uvnitř obou sítí v ose `ax` souřadnic A přes bod p (0 = bod není uvnitř obou); B se hledá ve svých souřadnicích */
function confirmLen(A: PairMesh, B: PairMesh, m: RelM, ax: 0 | 1, p: Vec3): number {
  const ca = crossings(A, p, ax === 0 ? [1, 0, 0] : [0, 1, 0]);
  const sa = ca && spanAt(ca, 0);
  if (!sa) return 0;
  const q = [p[0] - m[9], p[1] - m[10], p[2] - m[11]];
  const back = (v: ArrayLike<number>): Vec3 => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
  const cb = crossings(B, back(q), [m[ax * 3], m[ax * 3 + 1], m[ax * 3 + 2]]);
  const sb = cb && spanAt(cb, 0);
  if (!sb) return 0;
  return Math.max(0, Math.min(sa[1], sb[1]) - Math.max(sa[0], sb[0]));
}

/**
 * Odhad objemu průniku sítí A a B (B v poloze `m` vůči A). null = průnik ze sítí není prokazatelný (žádné nebo málo
 * potvrzených úseků delších než mez odchylky sítí).
 */
export function meshOverlap(A: PairMesh, B0: PairMesh, m: RelM): MeshOverlap | null {
  const boxB = movedBox(B0, m);
  const lo = [0, 1, 2].map((k) => Math.max(A.box[0][k], boxB[0][k]));
  const hi = [0, 1, 2].map((k) => Math.min(A.box[1][k], boxB[1][k]));
  if (lo.some((v, k) => !(v < hi[k]))) return null;
  const thr = 2 * (A.err + B0.err) + 1e-6;
  const w = hi[0] - lo[0];
  const h = hi[1] - lo[1];
  const cell = Math.max(Math.sqrt((w * h) / MAX_RAYS), thr / 4, 1e-6);
  const nx = Math.max(1, Math.ceil(w / cell));
  const ny = Math.max(1, Math.ceil(h / cell));
  const dx = w / nx;
  const dy = h / ny;
  const g: Rays = { x0: lo[0], y0: lo[1], dx, dy, nx, ny };
  const wa = windowed(A, SAME, lo[0], hi[0], lo[1], hi[1]);
  const inA = gridCrossings(wa.pos, wa.tri, g);
  const wb = windowed(B0, m, lo[0], hi[0], lo[1], hi[1]);
  const inB = gridCrossings(wb.pos, wb.tri, g, inA.head);
  let vol = 0;
  let hits = 0;
  let depth = 0;
  const deep: { p: Vec3; d: number }[] = [];
  const c: Vec3 = [0, 0, 0];
  const b0: Vec3 = [Infinity, Infinity, Infinity];
  const b1: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const cell = i * ny + j;
      if (inB.head[cell] < 0) continue;
      const ca = inA.at(cell);
      const cb = ca && inB.at(cell);
      if (!ca || !cb) continue;
      const x = rayX(g, i, j);
      const y = rayY(g, i, j);
      for (let p = 0; p + 1 < ca.length; p += 2)
        for (let q = 0; q + 1 < cb.length; q += 2) {
          const z0 = Math.max(ca[p], cb[q]);
          const z1 = Math.min(ca[p + 1], cb[q + 1]);
          if (!(z1 - z0 > thr)) continue;
          const mid: Vec3 = [x, y, (z0 + z1) / 2];
          // potvrzení v ose X a Y: dotyk svislých stěn dá dlouhý úsek v Z, napříč jen pásmo odchylky
          if (!(confirmLen(A, B0, m, 0, mid) > thr) || !(confirmLen(A, B0, m, 1, mid) > thr)) continue;
          const dv = (z1 - z0) * dx * dy;
          vol += dv;
          hits++;
          depth = Math.max(depth, z1 - z0);
          if (deep.length < 12 || z1 - z0 > deep[11].d) {
            deep.push({ p: mid, d: z1 - z0 });
            deep.sort((u, v) => v.d - u.d);
            deep.length = Math.min(deep.length, 12);
          }
          for (let k = 0; k < 3; k++) c[k] += mid[k] * dv;
          for (const pt of [
            [x, y, z0],
            [x, y, z1],
          ])
            for (let k = 0; k < 3; k++) {
              b0[k] = Math.min(b0[k], pt[k]);
              b1[k] = Math.max(b1[k], pt[k]);
            }
        }
    }
  if (hits < MIN_HITS || !(vol > 0)) return null;
  return { volume: vol, at: [c[0] / vol, c[1] / vol, c[2] / vol], box: [b0, b1], depth, rays: nx * ny, hits, thr, deep: deep.map((x) => x.p) };
}

/** počty pro testy: zkoumané dvojice, prokázané průniky, podezření z rozdílu */
export const overlapStats = { checked: 0, found: 0, suspect: 0 };

/**
 * Kontrola prázdného přesného průniku dvojice (asm-kernel `interference`): sítě z mezipaměti hrubé fáze (pair-gap.ts), odhad
 * průniku ze sítí. Vrací záznam dvojice s `mesh: true` (objem = odhad), nebo null (průnik ze sítí neprokázán / díl bez sítě).
 */
export function missedOverlap(ka: string, a: r.Shape3D, kb: string, b: r.Shape3D, m: RelM, tolerance: number): { v: number; c: Vec3; b: [Vec3, Vec3]; d: number; mesh: true } | null {
  // kolo 17f: dvojice jen z analytických ploch (šroub v díře, kolík, deska) průnik jádra nemine a sítě nemá – dřív se pro ni
  // v každém kroku pohybu zbytečně počítal rozdíl A − B (třetina času kontroly kolizí R10)
  if (!pairHasFree(ka, a, kb, b)) return null;
  let ms = pairMeshes(ka, a, kb, b, false);
  if (!ms) {
    if (!cutSuspect(a, b, m, tolerance, [ka, kb])) return null;
    overlapStats.suspect++;
    ms = pairMeshes(ka, a, kb, b);
  }
  if (!ms) return null;
  overlapStats.checked++;
  const o = meshOverlap(ms[0], ms[1], m);
  if (!o || !(o.volume > tolerance) || !insideBoth(a, b, m, o.deep)) return null;
  overlapStats.found++;
  return { v: o.volume, c: o.at, b: o.box, d: o.depth, mesh: true };
}

/* eslint-disable @typescript-eslint/no-explicit-any -- vazby OCCT bez typů */
/** objem tvaru OCCT (selhání → NaN) */
function volumeOf(oc: any, s: any): number {
  const p = new oc.GProp_GProps();
  try {
    const fine = splineMass({ wrapped: s });
    if (fine) return fine.volume;
    oc.BRepGProp.VolumeProperties(s, p, false, false, false);
    return p.Mass() as number;
  } catch {
    return NaN;
  } finally {
    p.delete();
  }
}

/** objemy dílů podle klíče (mez podezření) */
const sizes = new Map<string, number>();

/**
 * Podezření na průnik, který Common minul: objem A minus objem (A − B), B s polohou `m` (jako `pairCommon` – jen TopLoc, bez
 * kopie geometrie). Selhání rozdílu = podezření (rozhodnou sítě).
 */
export function cutSuspect(a: r.Shape3D, b: r.Shape3D, m: RelM, tolerance: number, keys?: [string, string]): boolean {
  const oc = r.getOC() as any;
  const rel = new oc.gp_Trsf();
  rel.SetValues(m[0], m[1], m[2], m[9], m[3], m[4], m[5], m[10], m[6], m[7], m[8], m[11]);
  rel.SetScaleFactor(1);
  const loc = new oc.TopLoc_Location(rel);
  const moved = b.wrapped.Moved(loc, false);
  loc.delete();
  rel.delete();
  const args = new oc.NCollection_List_TopoDS_Shape();
  const tools = new oc.NCollection_List_TopoDS_Shape();
  const op = new oc.BRepAlgoAPI_Cut();
  try {
    args.Append(a.wrapped);
    tools.Append(moved);
    op.SetArguments(args);
    op.SetTools(tools);
    op.SetNonDestructive(true);
    op.Build();
    if (op.HasErrors() || !op.IsDone()) return true;
    const res = op.Shape();
    try {
      const d = volumeChange(a.wrapped, res);
      if (d === 0) return false;
      const size = (s: r.Shape3D, key?: string) => {
        let v = key ? sizes.get(key) : undefined;
        if (v === undefined) {
          v = volumeOf(oc, s.wrapped);
          if (key) {
            if (sizes.size > 5000) sizes.clear();
            sizes.set(key, v);
          }
        }
        return v;
      };
      const va = size(a, keys?.[0]);
      // mez: 0,1 % menšího dílu – rozdíl a průnik se u dotyku liší o šum operací (pružina broušeným koncem na desce: 0,96 mm³
      // rozdílu při prázdném Common); minutý průnik lopatky s nábojem je tisíce mm³
      const vb = size(b, keys?.[1]);
      return !Number.isFinite(d) || Math.abs(d) > Math.max(tolerance, 1e-6 * Math.abs(va), 1e-3 * Math.min(Math.abs(va), Math.abs(vb)));
    } finally {
      res.delete();
    }
  } catch (bug0) {
    noteBug(bug0, "pair-overlap.cutSuspect");
    return true;
  } finally {
    op.Clear();
    op.delete();
    tools.delete();
    args.delete();
    moved.delete();
  }
}
