/** ZV28-05: plochy dílů kolem průniku – roviny a válce jako čísla, aby šly porovnat bez další booleovské operace. */
import * as r from "replicad";
import { fastBounds } from "../fastbox";
import type { Vec3 } from "../types";

export type Shape = r.Shape3D;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Oc = any;

/** rovina: normála ven + vzdálenost; válec: bod osy, směr, poloměr, dutina */
export type Sig = { n: number; box: [Vec3, Vec3] } & ({ kind: "plane"; dir: Vec3; off: number } | { kind: "cylinder"; o: Vec3; dir: Vec3; r: number; bore: boolean });
export type Cyl = Extract<Sig, { kind: "cylinder" }>;

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/** díl s víc plochami se neprochází celý (rada by trvala déle než oprava) */
const MAX_FACES = 3000;
const cache = new Map<string, Sig[]>();

/** roviny a válce tvaru v jeho souřadnicích; `key` = pamatovat si (díl sestavy) */
export function sigsOf(s: Shape, key?: string): Sig[] {
  const hit = key ? cache.get(key) : undefined;
  if (hit) return hit;
  const oc = r.getOC() as Oc;
  const out: Sig[] = [];
  const faces = s.faces;
  faces.slice(0, MAX_FACES).forEach((f, i) => {
    const plane = f.geomType === "PLANE";
    if (!plane && f.geomType !== "CYLINDRE") return;
    const box = fastBounds(f as unknown as Shape);
    const at = f.pointOnSurface(0.5, 0.5);
    const nv = f.normalAt(at);
    const p = at.toTuple() as Vec3;
    const n = nv.toTuple() as Vec3;
    at.delete();
    nv.delete();
    if (plane) return void out.push({ n: i + 1, box, kind: "plane", dir: n, off: dot(n, p) });
    const ad = new oc.BRepAdaptor_Surface(f.wrapped, true);
    try {
      const cy = ad.Cylinder();
      const ax = cy.Axis();
      const l = ax.Location();
      const d = ax.Direction();
      const o: Vec3 = [l.X(), l.Y(), l.Z()];
      const dir: Vec3 = [d.X(), d.Y(), d.Z()];
      const v = add(p, o, -1);
      out.push({ n: i + 1, box, kind: "cylinder", o, dir, r: cy.Radius(), bore: dot(add(v, dir, -dot(v, dir)), n) < 0 });
    } finally {
      ad.delete();
    }
  });
  if (key) {
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
    cache.set(key, out);
  }
  return out;
}

/** poloha [R po řádcích, t] použitá na popis plochy */
export function movedSig(s: Sig, m: number[]): Sig {
  const R = (v: Vec3): Vec3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const t: Vec3 = [m[9], m[10], m[11]];
  const c = Array.from({ length: 8 }, (_, k) => add(R([s.box[k & 1][0], s.box[(k >> 1) & 1][1], s.box[k >> 2][2]]), t));
  const box: [Vec3, Vec3] = [[0, 1, 2].map((i) => Math.min(...c.map((p) => p[i]))) as Vec3, [0, 1, 2].map((i) => Math.max(...c.map((p) => p[i]))) as Vec3];
  const dir = R(s.dir);
  return s.kind === "plane" ? { ...s, box, dir, off: s.off + dot(dir, t) } : { ...s, box, dir, o: add(R(s.o), t) };
}

export const overlap = (a: [Vec3, Vec3], b: [Vec3, Vec3], eps = 0.01) => [0, 1, 2].every((i) => a[0][i] <= b[1][i] + eps && b[0][i] <= a[1][i] + eps);
export const parallel = (a: Vec3, b: Vec3, tol = 1e-5) => Math.abs(dot(a, b)) > 1 - tol;
/** kolmá vzdálenost dvou rovnoběžných os a směr od `a` k `b` */
export function axisOffset(a: Cyl, b: Cyl): Vec3 {
  const v = add(b.o, a.o, -1);
  return add(v, a.dir, -dot(v, a.dir));
}
/** leží plocha průniku `x` na ploše dílu `f`? */
export function sameSurface(x: Sig, f: Sig): boolean {
  if (x.kind === "plane") return f.kind === "plane" && dot(x.dir, f.dir) > 1 - 1e-7 && Math.abs(x.off - f.off) < 2e-3;
  return f.kind === "cylinder" && Math.abs(x.r - f.r) < 1e-3 && parallel(x.dir, f.dir) && len(axisOffset(x, f)) < 2e-3;
}

/** body povrchu tvaru (síť) – pro rozsah podél směru */
export function pointsOf(s: Shape): Float64Array {
  const m = s.mesh({ tolerance: 0.01, angularTolerance: 0.1 });
  return Float64Array.from(m.vertices);
}
export function extent(p: Float64Array, d: Vec3): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let k = 0; k + 2 < p.length; k += 3) {
    const t = p[k] * d[0] + p[k + 1] * d[1] + p[k + 2] * d[2];
    if (t < lo) lo = t;
    if (t > hi) hi = t;
  }
  return [lo, hi];
}
