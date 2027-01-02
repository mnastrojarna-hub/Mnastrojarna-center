/**
 * ZV28-05: operace jádra `clashAdvice` – ke skutečné kolizi najde plochy, nejspíš příčinu a radu. Každá rada se hned vyzkouší na
 * přesných tělesech (posunutý, pootočený nebo převrtaný díl se znovu protne) a vrátí se jen ta, po které průnik zmizí. Posun se
 * navíc zkontroluje proti okolním dílům.
 */
import * as r from "replicad";
import { apply3, eulerXYZ, mul3, rotMatrix, type FlatComponent, type Mat3 } from "../assembly";
import { pairIntersection } from "../asm-clash";
import { relOf, rtOf } from "../asm-kernel";
import { boolOp, volumeOf } from "../clash-detail";
import { fastBounds } from "../fastbox";
import type { CadDoc, Placement, Vec3 } from "../types";
import { add, dot, extent, len, movedSig, mul, overlap, pointsOf, sameSurface, sigsOf, type Shape, type Sig } from "./kolize-plochy";
import { findCause, gearOf, meshTurn, type Drill, type Found, type Side } from "./kolize-pricina";
import type { ClashAdvice, ClashFace, ClashFix } from "./kolize-typ";

const TOL = 1e-3;
const r4 = (v: number) => Math.round(v * 1e4) / 1e4 + 0;
const v4 = (v: Vec3) => v.map(r4) as Vec3;
const inv = (m: Mat3, v: Vec3): Vec3 => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
const turned = (p: Placement, rotation: Vec3): Placement => ({ ...p, rotation });
const moved = (p: Placement, by: Vec3): Placement => ({ ...p, position: add(p.position, by) });

/** nejbližší natočení po 90° a odchylka od něj [°] */
function snap(R: Mat3): { R: Mat3; deg: number } {
  const q = R.map((v) => (Math.abs(v) > 0.7072 ? Math.sign(v) : 0)) as unknown as Mat3;
  if ([0, 1, 2].some((i) => Math.abs(q[i * 3]) + Math.abs(q[i * 3 + 1]) + Math.abs(q[i * 3 + 2]) !== 1)) return { R, deg: 0 };
  const tr = R.reduce((a, v, i) => a + v * q[i], 0);
  return { R: q, deg: (Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2))) * 180) / Math.PI };
}

export type Leaf = { f: FlatComponent; body: Shape; /** plochy původního dílu, když se závity rozvrtaly (čísla ploch) */ orig?: Sig[] };

export class Pairing {
  /** komponenta, kterou se hýbe: první, kde se cesty dílů liší */
  readonly mover: "a" | "b";
  readonly comp: string[];
  constructor(readonly doc: CadDoc, readonly A: Leaf, readonly B: Leaf, readonly va: number, readonly vb: number, readonly others: (comp: string[], by: Vec3) => Promise<string[][]>) {
    const a = A.f.path;
    const b = B.f.path;
    let k = 0;
    while (k < a.length - 1 && k < b.length - 1 && a[k] === b[k]) k++;
    const fixed = (id: string) => !k && !!doc.components?.find((c) => c.id === id)?.fixed;
    const held = (id: string) => !k && !!doc.mates?.some((m) => !m.suppressed && (m.a.compId === id || m.b.compId === id));
    const rank = (id: string, v: number) => (fixed(id) ? 1e30 : 0) + (held(id) ? 1e20 : 0) + v;
    this.mover = rank(a[k], va) < rank(b[k], vb) ? "a" : "b";
    this.comp = (this.mover === "a" ? a : b).slice(0, k + 1);
  }
  private get me() {
    return this.mover === "a" ? this.A : this.B;
  }
  /** společný objem po změně umístění hýbaného dílu; `cross` = i těleso průniku */
  cross(at: Placement): { v: number; pts: Float64Array | null } {
    const pa = this.mover === "a" ? at : this.A.f.placement;
    const pb = this.mover === "b" ? at : this.B.f.placement;
    const ra = rtOf(pa);
    const x = pairIntersection(this.A.body, this.B.body, relOf(ra, rtOf(pb)).m);
    if (!x) return { v: Infinity, pts: null };
    try {
      const v = volumeOf(x);
      if (!(v > TOL)) return { v: 0, pts: null };
      // body průniku ve světě
      const p = pointsOf(x);
      for (let i = 0; i + 2 < p.length; i += 3) p.set(add(apply3(ra.R as unknown as Mat3, [p[i], p[i + 1], p[i + 2]]), ra.t), i);
      return { v, pts: p };
    } finally {
      x.delete();
    }
  }
  /** nejkratší posun ven jedním ze směrů `dirs` (svět, směr pohybu hýbaného dílu) od umístění `from` */
  async push(from: Placement, pts: Float64Array, dirs: Vec3[], until: number): Promise<{ by: Vec3; d: number; hits: string[][] } | null> {
    const list: { d: Vec3; len: number }[] = [];
    for (const d of dirs) {
      if (list.some((q) => dot(q.d, d) > 1 - 1e-6)) continue;
      const [lo, hi] = extent(pts, d);
      list.push({ d, len: hi - lo });
    }
    list.sort((p, q) => p.len - q.len);
    let best: { by: Vec3; d: number; hits: string[][] } | null = null;
    let left = 6;
    for (const c of list.slice(0, 10)) {
      if ((best && !best.hits.length) || !left || Date.now() > until) break;
      let d = c.len;
      for (let i = 0; i < 4; i++) {
        // zaokrouhlit ven: rada se zadává textem na 0,001 mm
        const by = mul(c.d, Math.ceil(d * 1000 - 1e-3) / 1000 + (Math.max(...c.d.map(Math.abs)) > 0.999999 ? 0 : 0.001)).map((v) => Math.round(v * 1000) / 1000 + 0) as Vec3;
        const at = moved(from, by);
        const q = this.cross(at);
        if (!q.v) {
          left--;
          const hits = await this.others(this.comp, by);
          if (!best || hits.length < best.hits.length) best = { by, d: len(by), hits };
          break;
        }
        if (!q.pts) break;
        const [lo, hi] = extent(q.pts, c.d);
        d += Math.max(hi - lo, 1e-3);
      }
    }
    return best;
  }
  get at(): Placement {
    return this.me.f.placement;
  }
}

/** převrtání: dutina Ø d od `at` směrem `dir` v dílu s dírou; true = průnik zmizel */
function drilled(h: Shape, t: Shape, m: number[], d: Drill): boolean {
  const tool = r.makeCylinder(d.r, d.depth, d.at as never, d.dir as never) as Shape;
  const cut = boolOp("cut", h, tool);
  tool.delete();
  if (!cut) return false;
  const x = pairIntersection(cut, t, m);
  cut.delete();
  if (!x) return false;
  const v = volumeOf(x);
  x.delete();
  return v < TOL;
}

const faceOf = (s: Sig, R: Mat3): ClashFace => (s.kind === "plane" ? { n: s.n, kind: "plane", dir: v4(apply3(R, s.dir)) } : { n: s.n, kind: "cylinder", d: r4(2 * s.r), ...(s.bore ? { bore: true } : {}) });

export async function advise(w: Pairing, until: number): Promise<Omit<ClashAdvice, "aPath" | "bPath"> | null> {
  const { A, B } = w;
  const ra = rtOf(A.f.placement);
  const RA = ra.R as unknown as Mat3;
  const rel = relOf(ra, rtOf(B.f.placement));
  const x = pairIntersection(A.body, B.body, rel.m);
  if (!x) return null;
  let volume: number;
  let xs: Sig[];
  let pts: Float64Array;
  let box: [Vec3, Vec3];
  try {
    volume = volumeOf(x);
    if (!(volume > TOL)) return null;
    xs = sigsOf(x);
    pts = pointsOf(x);
    box = fastBounds(x);
  } finally {
    x.delete();
  }
  const docOf = (l: Leaf) => (l.f.comp.source.kind === "part" ? l.f.comp.source.doc : null);
  const side = (l: Leaf, all: Sig[], v: number): Side => ({ all, hit: all.filter((f) => overlap(f.box, box) && xs.some((q) => sameSurface(q, f))), volume: v, doc: docOf(l), });
  const sa = side(A, sigsOf(A.body, A.f.key), w.va);
  const sb = side(B, sigsOf(B.body, B.f.key).map((s) => movedSig(s, rel.m)), w.vb);
  const sn = snap(rel.m.slice(0, 9) as unknown as Mat3);
  let why: Found = findCause(sa, sb, rel.m, pts, volume, sn.deg);
  const fixes: ClashFix[] = [];
  let hits: string[][] = [];
  let out: number | undefined;
  const num = (l: Leaf, m: number[] | null) => (f: Sig): ClashFace => ({ ...faceOf(f, RA), ...(l.orig ? { n: l.orig.find((o) => sameSurface(f, m ? movedSig(o, m) : o))?.n ?? 0 } : {}) });
  const face = { facesA: sa.hit.map(num(A, null)), facesB: sb.hit.map(num(B, rel.m)) };
  if (why.cause === "duplicate") return { cause: "duplicate", args: [], ...face, fixes: [{ kind: "remove", comp: w.comp }] };
  const sgn = w.mover === "b" ? 1 : -1;
  const world = (v: Vec3) => mul(apply3(RA, v), sgn);
  const wpts = pts.slice();
  for (let i = 0; i + 2 < wpts.length; i += 3) wpts.set(add(apply3(RA, [pts[i], pts[i + 1], pts[i + 2]]), ra.t), i);

  // srovnat osy (hřídel a díra, ozubená kola)
  if (why.align) {
    const by = world(why.align).map((v) => Math.round(v * 1e4) / 1e4 + 0) as Vec3;
    const to = w.cross(moved(w.at, by));
    if (!to.v) fixes.push({ kind: "move", comp: w.comp, by });
    else if (why.cause === "gear") {
      // po srovnání osové vzdálenosti ještě natočit zub do mezery; kola bez boční vůle potřebují setiny modulu navíc
      const za = gearOf(sa.doc)!;
      const zb = gearOf(sb.doc)!;
      const turn = meshTurn(rel.m, za.z, zb.z, w.mover);
      const rotation = eulerXYZ(mul3(rotMatrix(w.at.rotation), [Math.cos(turn), -Math.sin(turn), 0, Math.sin(turn), Math.cos(turn), 0, 0, 0, 1])).map(r4) as Vec3;
      for (const gap of [0, 0.01, 0.02, 0.05]) {
        const far = by.map((v) => Math.round(v * (1 + (gap * za.m) / len(by)) * 1e4) / 1e4 + 0) as Vec3;
        if (w.cross(turned(moved(w.at, far), rotation)).v) continue;
        fixes.push({ kind: "turn", comp: w.comp, rotation, by: far });
        break;
      }
    }
  }
  // převrtat díl s dírou (jen vlastní díl – načtený soubor se vrtá jinak)
  if (why.drill) {
    const h = why.drill.side === "a" ? A : B;
    const t = h === A ? B : A;
    const m = h === A ? rel.m : relOf(rtOf(B.f.placement), ra).m;
    const Ri = rel.m.slice(0, 9) as unknown as Mat3;
    const local = (p: Vec3) => (h === A ? p : inv(Ri, add(p, [rel.m[9], rel.m[10], rel.m[11]], -1)));
    const d: Drill = { ...why.drill, r: Math.ceil(why.drill.r * 1e4 - 1e-3) / 1e4, depth: Math.ceil(why.drill.depth * 1e3 - 1e-3) / 1e3, at: v4(local(why.drill.at)), dir: (h === A ? why.drill.dir : inv(Ri, why.drill.dir)).map((v) => Math.round(v * 1e6) / 1e6 + 0) as Vec3 };
    if (docOf(h) && h.f.path.length === 1 && drilled(h.body, t.body, m, d)) fixes.push({ kind: "hole", comp: h.f.path, d: r4(2 * d.r), depth: d.depth, at: d.at, dir: d.dir });
  }
  // srovnat pootočený díl
  if (why.cause === "turned") {
    const R = mul3(RA, w.mover === "b" ? sn.R : [1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const fixR = w.mover === "b" ? R : mul3(rotMatrix(B.f.placement.rotation), [sn.R[0], sn.R[3], sn.R[6], sn.R[1], sn.R[4], sn.R[7], sn.R[2], sn.R[5], sn.R[8]]);
    const rotation = eulerXYZ(fixR).map(r4) as Vec3;
    const at = turned(w.at, rotation);
    const q = w.cross(at);
    const only = w.comp.length === w[w.mover === "a" ? "A" : "B"].f.path.length;
    if (only && !q.v) fixes.push({ kind: "turn", comp: w.comp, rotation });
    else if (only && q.pts) {
      const p = await w.push(at, q.pts, axes(fixR), until);
      if (p) {
        fixes.push({ kind: "turn", comp: w.comp, rotation, by: p.by });
        hits = p.hits;
      }
    }
  }
  // nejkratší cesta ven: normály rovin na průniku, osa hřídele, osy obou dílů
  const dirs = [...sa.hit.filter((f) => f.kind === "plane").map((f) => world(f.dir)), ...sb.hit.filter((f) => f.kind === "plane").map((f) => mul(world(f.dir), -1))];
  const ax = why.axis ? [world(why.axis), mul(world(why.axis), -1)] : [];
  const round = why.cause === "head" || why.cause === "bottom" || why.cause === "oversize" || why.cause === "nohole";
  const p = await w.push(w.at, wpts, round ? ax : [...dirs, ...ax, ...axes(RA), ...axes(rotMatrix(B.f.placement.rotation))], until);
  if (p) {
    out = r4(p.d);
    if (why.cause === "pushed" && p.d < 0.1) why = { cause: "small", args: [out] };
    if (!fixes.length) hits = p.hits;
    // zvednutá hlava je správná oprava zapadlé hlavy; u díry má přednost převrtání
    const mv: ClashFix = { kind: "move", comp: w.comp, by: p.by };
    if (why.cause === "head" || !fixes.length) fixes.unshift(mv);
    else if (why.cause === "bottom") fixes.push(mv);
  }
  // nejdřív plochy, které stojí v cestě radě: roviny kolmé na posun, u hřídele a díry válce
  const by = fixes[0] && "by" in fixes[0] && fixes[0].by ? fixes[0].by : p?.by;
  const main = (f: ClashFace) => (f.kind === "cylinder" ? (round || why.cause === "offaxis" ? 0 : 1) : by && Math.abs(dot(f.dir!, by)) > 0.99 * len(by) ? 0 : 2);
  for (const l of [face.facesA, face.facesB]) l.sort((a, b) => main(a) - main(b));
  return { cause: why.cause, args: why.args.map(r4), ...face, ...(out !== undefined ? { out } : {}), fixes, ...(hits.length ? { hits } : {}) };
}
const axes = (R: Mat3): Vec3[] => [0, 1, 2].flatMap((i) => [[R[i], R[i + 3], R[i + 6]] as Vec3, [-R[i], -R[i + 3], -R[i + 6]] as Vec3]);
