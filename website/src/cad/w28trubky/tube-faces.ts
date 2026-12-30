/**
 * TR28-08 – výtah tělesa pro kóty bez ploch trubky, kterou celou určuje tabulka na výkrese (body osy, poloměry, průřez, konce,
 * díry). Plocha se pozná podle polohy na trubce, ne podle hodnoty: Ø30 v jiném prvku dílu se kótuje dál.
 */
import type { GBox, PartGeom } from "../drawing-dims-geom";
import type { CadDoc, Vec3 } from "../types";
import { dirAt, formedWall } from "./ends";
import { endFrame } from "./end-frame";
import { at3, segFrames } from "./path";
import { holeRows } from "./report";
import { tubeSpecs } from "./table";

const E = 0.01;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(...a);
const para = (a: Vec3, b: Vec3) => Math.abs(Math.abs(dot(a, b)) - 1) < 1e-6;
/** vzdálenost bodu od přímky */
const off = (p: Vec3, a: Vec3, d: Vec3) => {
  const v = sub(p, a);
  return len(sub(v, d.map((x) => x * dot(v, d)) as Vec3));
};
const unit2 = (x: number, y: number) => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
const corners = ([a, b]: GBox): Vec3[] => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [0, 1, 2].map((i) => (k & (1 << i) ? b : a)[i]) as Vec3);

type Line = { p: Vec3; d: Vec3; r: (r: number) => boolean; lo: number; hi: number };
export function tubeFaces<G extends PartGeom | undefined>(g: G, doc: CadDoc): G {
  if (!g) return g;
  const drop = new Set<number>();
  for (const { spec } of tubeSpecs(doc)) {
    const { path, sec } = spec;
    const near = (a: number, b: number) => Math.abs(a - b) < E;
    const reach = Math.hypot(sec.w, sec.h) / 2;
    const round = sec.kind === "round";
    const radii = [sec.w / 2, ...(sec.t ? [sec.w / 2 - sec.t] : [])];
    const own = (r: number) => (round ? radii.some((x) => near(x, r)) : r < reach + E);
    const lines: Line[] = [];
    const bends: { c: Vec3; a: Vec3; R: number }[] = [];
    path.segs.forEach((s) => void (s.kind === "line" ? lines.push({ p: s.from, d: s.dir, r: own, lo: -E, hi: s.len + E }) : bends.push({ c: s.center, a: s.axis, R: s.r })));
    // konce: tvarovaná stěna, válec sedla a řezná rovina
    const flats: { n: Vec3; c: Vec3 }[] = [];
    let far = reach;
    for (const side of ["a", "b"] as const) {
      const e = spec.ends[side];
      const f = endFrame(path, spec.roll, side);
      const [x, y] = dirAt(e.rot);
      const q0: { p: Vec3 } & Omit<typeof f, "p"> = { ...f, p: [0, 0, 0] };
      const wall = round ? formedWall(e, sec.w / 2, sec.t) : null;
      if (wall) {
        const rs = [...wall.outer, ...wall.inner].map((w) => w.r);
        far = Math.max(far, ...rs);
        lines.push({ p: f.p, d: f.d, r: (r) => rs.some((v) => near(v, r)), lo: -wall.from - E, hi: E });
      }
      if (e.kind === "cope") {
        const A = (e.ax * Math.PI) / 180;
        const p = at3(q0, x, y);
        const b = at3(q0, -y, x);
        const m = p.map((v, k) => Math.sin(A) * v + Math.cos(A) * f.d[k]) as Vec3;
        lines.push({ p: f.p.map((v, k) => v + b[k] * e.off) as Vec3, d: m, r: (r) => near(r, e.d / 2 + e.gap), lo: -1e9, hi: 1e9 });
      }
      const t = e.kind === "miter" ? (e.ang * Math.PI) / 180 : 0;
      const n = at3(q0, -x * Math.sin(t), -y * Math.sin(t), Math.cos(t));
      flats.push({ n, c: f.p });
      for (const s of [e.t, 2 * e.t, sec.t]) flats.push({ n, c: at3(f, 0, 0, -s) });
    }
    for (const h of holeRows(spec)) lines.push({ p: h.p, d: h.dir, r: (r) => near(r, h.d / 2), lo: -2 * sec.w, hi: 2 * sec.w });
    const onLine = (p: Vec3, d: Vec3, r: number, box?: GBox) =>
      lines.some((l) => {
        if (!para(l.d, d) || off(p, l.p, l.d) > (round ? E : reach) || !l.r(r)) return false;
        const c = box ? (box[0].map((v, k) => (v + box[1][k]) / 2) as Vec3) : p;
        const s = dot(sub(c, l.p), l.d);
        return s > l.lo - far && s < l.hi + far;
      });
    // boky hranatého průřezu: rovina stěny v kterémkoli úseku (jádro spojí souvislé roviny přes ohyb do jedné plochy)
    const all = [...path.segs.flatMap((s) => (s.kind === "line" ? [s.from, s.from.map((v, k) => v + s.dir[k] * s.len) as Vec3] : [s.at]))];
    const lo = [0, 1, 2].map((k) => Math.min(...all.map((p) => p[k])) - 2 * reach);
    const hi = [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k])) + 2 * reach);
    const sides = round ? [] : segFrames(path, spec.roll).flatMap((f) => [sec.outer, ...sec.inner].flatMap((g) => g.flatMap((s) => (s.kind === "line" ? [{ c: at3(f, ...s.a), n: at3({ ...f, p: [0, 0, 0] }, ...(unit2(s.b[1] - s.a[1], s.a[0] - s.b[0]) as [number, number])) }] : []))));
    const onSide = (p: { n: Vec3; c: Vec3; box?: GBox }) => sides.some((s) => para(s.n, p.n) && Math.abs(dot(sub(p.c, s.c), s.n)) < E) && (!p.box || [0, 1, 2].every((k) => p.box![0][k] > lo[k] && p.box![1][k] < hi[k]));
    const pressedEnd = spec.ends.a.kind === "press" || spec.ends.b.kind === "press";
    const inTube = (box: GBox | undefined) => {
      if (!box) return false;
      const c = corners(box);
      return lines.some((l) => l.hi < 1e8 && c.every((p) => off(p, l.p, l.d) < far * Math.SQRT2 + E && dot(sub(p, l.p), l.d) > l.lo - far && dot(sub(p, l.p), l.d) < l.hi + far)) || bends.some((b) => c.every((p) => Math.abs(dot(sub(p, b.c), b.a)) < reach + E && len(sub(p, b.c)) < Math.SQRT2 * (b.R + reach) + E));
    };
    for (const c of g.cyls) if ((pressedEnd && !lines.some((l) => para(l.d, c.dir) && off(c.p, l.p, l.d) < E) && inTube(c.box)) || onLine(c.p, c.dir, c.r, c.box) || (!round && bends.some((b) => para(b.a, c.dir) && off(c.p, b.c, b.a) < E && Math.abs(c.r - b.R) < reach + E))) drop.add(c.face);
    for (const t of g.tori) {
      const c = t.p.map((v, k) => v + t.dir[k] * t.t) as Vec3;
      if (bends.some((b) => para(b.a, t.dir) && off(c, b.c, b.a) < E && Math.abs(dot(sub(c, b.c), b.a)) < reach && Math.abs(t.R - b.R) < reach) || (inTube(t.box) && lines.some((l) => para(l.d, t.dir) && off(c, l.p, l.d) < E))) drop.add(t.face);
    }
    for (const c of g.cones) if (inTube(c.box) && lines.some((l) => para(l.d, c.dir) && off(c.p, l.p, l.d) < E)) drop.add(c.face);
    for (const p of g.planes) if (inTube(p.box) && (flats.some((f) => para(f.n, p.n) && Math.abs(dot(sub(p.c, f.c), p.n)) < E) || pressedEnd) || onSide(p)) drop.add(p.face);
    for (const o of g.others ?? []) if (inTube(o.box)) drop.add(o.face);
  }
  if (!drop.size) return g;
  const keep = <T extends { face: number }>(l: T[]) => l.filter((x) => !drop.has(x.face));
  const others = (g.others ?? []).filter((o) => drop.has(o.face));
  return { ...g, cyls: keep(g.cyls), cones: keep(g.cones), tori: keep(g.tori), planes: keep(g.planes), ...(g.others ? { others: keep(g.others), otherArea: Math.max(0, g.otherArea - others.reduce((s, o) => s + o.area, 0)) } : {}) };
}
/** trubka v dílu (tabulka na výkresu ji celou určuje) */
export const hasTubes = (doc: CadDoc) => tubeSpecs(doc).length > 0;
