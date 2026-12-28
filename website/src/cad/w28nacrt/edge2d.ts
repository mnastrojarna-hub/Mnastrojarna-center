/**
 * NA28-01: přesný průmět hran modelu do roviny skici. Úsečka zůstane úsečkou, kružnice kolmo na rovinu kružnicí (oblouk
 * obloukem), šikmá kružnice elipsou; ostatní křivky jsou hladká křivka přes body. Podle těchto entit skicář uchopuje rohy,
 * středy a hrany a stavba podle nich drží navázané entity při změně modelu.
 */
import * as r from "replicad";
import { edgeSig, entityIndex, refTarget, type ResolveCtx, V } from "../ref-resolve";
import { planeBasis } from "../defaults";
import type { EdgeLink, SketchPlane, Vec2, Vec3 } from "../types";
import { quiet } from "../w28hlaseni/quiet";
import type { BareEntity, ModelEdge } from "./model-refs";
import { seamHashes } from "./seams";

type Shape = r.Shape3D;
type GpPnt = { X(): number; Y(): number; Z(): number };
type GpConic = { Location(): GpPnt; Axis(): { Direction(): GpPnt }; Radius(): number };

/** od kolika hran se promítají jen hrany v rovině skici (uchopování podle tisíců hran by jen rušilo) */
export const ALL_EDGES_MAX = 3000;
const FLAT = 0.01;
const r7 = (v: number) => Math.round(v * 1e7) / 1e7 + 0;
const vec = (p: GpPnt): Vec3 => [p.X(), p.Y(), p.Z()];
const pt = (e: r.Edge, t: number): Vec3 => {
  const p = e.pointAt(t);
  const v: Vec3 = [p.x, p.y, p.z];
  p.delete?.();
  return v;
};

type Basis = ReturnType<typeof planeBasis>;
const local = (b: Basis, p: Vec3): Vec3 => {
  const d = V.sub(p, b.origin as Vec3);
  return [V.dot(d, b.x as Vec3), V.dot(d, b.y as Vec3), V.dot(d, b.n as Vec3)];
};
const xy = (p: Vec3): Vec2 => [r7(p[0]), r7(p[1])];
const gap = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lineOf = (a: Vec2, b: Vec2): BareEntity => (gap(a, b) < 1e-5 ? { type: "point", p: a } : { type: "line", a, b });

/** průmět jedné hrany; `flat` = hrana leží v rovině skici */
export function projectEdge(e: r.Edge, plane: SketchPlane): { entity: BareEntity; flat: boolean } | null {
  const b = planeBasis(plane);
  const type = e.geomType as string;
  const P = (t: number) => local(b, pt(e, t));
  const ends = [P(0), P(0.5), P(1)];
  const flatOf = (ps: Vec3[]) => ps.every((p) => Math.abs(p[2]) <= FLAT);
  if (type === "LINE") return { entity: lineOf(xy(ends[0]), xy(ends[2])), flat: flatOf(ends) };
  const closed = V.len(V.sub(ends[0], ends[2])) < 1e-6;
  if (type === "CIRCLE") {
    const curve = e.curve;
    const c = (curve.wrapped as unknown as { Circle(): GpConic }).Circle();
    const centre = local(b, vec(c.Location()));
    const axis = vec(c.Axis().Direction());
    const rad = c.Radius();
    curve.delete();
    const n: Vec3 = [V.dot(axis, b.x as Vec3), V.dot(axis, b.y as Vec3), V.dot(axis, b.n as Vec3)];
    const tilt = Math.hypot(n[0], n[1]);
    if (tilt < 1e-7) {
      const [cx, cy] = xy(centre);
      return { entity: closed ? { type: "circle", cx, cy, r: r7(rad) } : { type: "arc", a: xy(ends[0]), b: xy(ends[1]), c: xy(ends[2]) }, flat: flatOf(ends) };
    }
    const along: Vec2 = [-n[1] / tilt, n[0] / tilt]; // směr v rovině, ve kterém se kružnice nezkrátí
    if (Math.abs(n[2]) < 1e-7) {
      // kružnice kolmo na rovinu = úsečka
      const at = (t: number) => (P(t)[0] - centre[0]) * along[0] + (P(t)[1] - centre[1]) * along[1];
      let lo = -rad;
      let hi = rad;
      if (!closed) {
        const s = Array.from({ length: 65 }, (_, i) => at(i / 64));
        [lo, hi] = [Math.min(...s), Math.max(...s)];
      }
      const q = (s: number): Vec2 => [r7(centre[0] + along[0] * s), r7(centre[1] + along[1] * s)];
      return { entity: lineOf(q(lo), q(hi)), flat: false };
    }
    if (closed) return { entity: { type: "ellipse", cx: r7(centre[0]), cy: r7(centre[1]), rx: r7(rad), ry: r7(rad * Math.abs(n[2])), angle: r7((Math.atan2(along[1], along[0]) * 180) / Math.PI) }, flat: false };
  }
  const N = 16;
  const ps = Array.from({ length: N + 1 }, (_, i) => P(i / N));
  const pts = ps.map(xy).filter((p, i, a) => !i || gap(p, a[i - 1]) > 1e-5);
  if (pts.length < 2) return { entity: { type: "point", p: pts[0] }, flat: false };
  if (closed) pts.pop();
  if (pts.length < 3) return { entity: lineOf(pts[0], pts[pts.length - 1]), flat: flatOf(ps) };
  return { entity: { type: "spline", points: pts, closed }, flat: flatOf(ps) };
}

const keyOf = (e: BareEntity): string => {
  const f = (p: Vec2) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
  if (e.type === "line") return `L${[f(e.a), f(e.b)].sort().join("|")}`;
  if (e.type === "arc") return `A${[f(e.a), f(e.c)].sort().join("|")}|${f(e.b)}`;
  if (e.type === "circle") return `C${f([e.cx, e.cy])}|${e.r.toFixed(4)}`;
  if (e.type === "point") return `P${f(e.p)}`;
  return JSON.stringify(e);
};

/** hrany všech těles dílu v rovině skici; hrany se stejným průmětem jen jednou (přednost má hrana ležící v rovině) */
export function modelEdges(bodies: { shape: Shape; body?: string }[], plane: SketchPlane): ModelEdge[] {
  const all: ModelEdge[] = [];
  const total = bodies.reduce((n, b) => n + b.shape.edges.length, 0);
  for (const { shape, body } of bodies) {
    const seams = seamHashes(shape);
    shape.edges.forEach((e, index) => {
      if (seams.has(e.hashCode)) return;
      const p = quiet0(() => projectEdge(e, plane));
      if (!p || (!p.flat && total > ALL_EDGES_MAX)) return;
      const sig = quiet0(() => edgeSig(e));
      all.push({ link: { index, ...(sig ? { sig } : {}), ...(body ? { body } : {}) }, entity: p.entity, flat: p.flat });
    });
  }
  const seen = new Set<string>();
  return all
    .sort((a, b) => Number(b.flat) - Number(a.flat))
    .filter((m) => {
      const k = keyOf(m.entity);
      return seen.has(k) ? false : (seen.add(k), true);
    });
}
const quiet0 = <T>(fn: () => T): T | null => {
  try {
    return fn();
  } catch (e) {
    return quiet(e, "edge2d.edge", null);
  }
};

/** dnešní průmět navázané hrany (stavba dokumentu); hranu, která už v modelu není, ohlásí výjimkou */
export function linkedEdge(ctx: ResolveCtx, link: EdgeLink, plane: SketchPlane): ModelEdge | null {
  const t = refTarget(ctx, { kind: "edge", ...link });
  const index = entityIndex(t.shape, "edge", t.index, link.sig);
  const e = t.shape.edges[index];
  const p = projectEdge(e, plane);
  return p && { link: { ...link, index, sig: edgeSig(e) }, entity: p.entity, flat: p.flat };
}
