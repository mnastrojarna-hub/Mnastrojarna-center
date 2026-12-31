/**
 * MO28-97: osa kuželové, toroidní a obecné rotační plochy. Jádro pro web neumí vydat `gp_Cone` ani `gp_Torus`
 * (`BRepAdaptor_Surface.Cone()` vždy vyhodí „unbound types“), takže každá kuželová plocha byla pro vazby „jiná plocha“ a v měření
 * neměla osu ani úhel. Kužel se proto čte z `Geom_ConicalSurface`, ostatní rotační plochy z bodů jejich rovnoběžek.
 */
import * as r from "replicad";
import type { Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

type Pt = { X(): number; Y(): number; Z(): number; delete?(): void };
type ConeSurf = { Axis(): { Location(): Pt; Direction(): Pt }; Position(): { Direct(): boolean }; RefRadius(): number; SemiAngle(): number; delete?(): void };
type Adaptor = { FirstUParameter(): number; LastUParameter(): number; FirstVParameter(): number; LastVParameter(): number; Value(u: number, v: number): Pt; delete(): void };

/** osa plochy; `radius` = referenční poloměr kužele / největší poloměr anuloidu a rotační plochy */
export type FaceAxis = { origin: Vec3; dir: Vec3; radius: number; semiAngle?: number; major?: number; minor?: number; direct?: boolean };

const xyz = (p: Pt): Vec3 => {
  const o: Vec3 = [p.X(), p.Y(), p.Z()];
  p.delete?.();
  return o;
};
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/** Kružnice třemi body: střed, normála a poloměr (null = body leží na přímce). */
export function circleOf3(a: Vec3, b: Vec3, c: Vec3): { center: Vec3; normal: Vec3; radius: number } | null {
  const u = sub(b, a);
  const v = sub(c, a);
  const n = cross(u, v);
  const n2 = dot(n, n);
  if (!(Math.sqrt(n2) > 1e-6 * len(u) * len(v)) || n2 < 1e-24) return null;
  const p = cross(n, u);
  const q = cross(v, n);
  const k = [0, 1, 2].map((i) => (dot(v, v) * p[i] + dot(u, u) * q[i]) / (2 * n2)) as Vec3;
  const l = Math.sqrt(n2);
  return { center: [a[0] + k[0], a[1] + k[1], a[2] + k[2]], normal: [n[0] / l, n[1] / l, n[2] / l], radius: len(k) };
}

/** Kužel plochy: osa, poloměr v počátku soustavy a poloviční úhel (null = plocha není kuželová). */
export function coneOf(face: r.Face): Required<Pick<FaceAxis, "origin" | "dir" | "radius" | "semiAngle" | "direct">> | null {
  if ((face.geomType as string) !== "CONE") return null;
  try {
    const s = (r.getOC() as unknown as { BRep_Tool: { Surface(f: unknown): ConeSurf } }).BRep_Tool.Surface(face.wrapped);
    const ax = s.Axis();
    const out = { origin: xyz(ax.Location()), dir: xyz(ax.Direction()), radius: s.RefRadius(), semiAngle: s.SemiAngle(), direct: s.Position().Direct() };
    s.delete?.();
    return out;
  } catch (bug0) {
    noteBug(bug0, "w28klikani.coneOf");
    return null;
  }
}

const adaptor = (face: r.Face, restrict: boolean): Adaptor =>
  new (r.getOC() as unknown as { BRepAdaptor_Surface: new (f: unknown, restrict: boolean) => Adaptor }).BRepAdaptor_Surface(face.wrapped, restrict);

/** Osa rotační plochy (kužel, anuloid, plocha vzniklá rotací křivky); null = plocha rotační není nebo osu nejde určit. */
export function faceAxis(face: r.Face): FaceAxis | null {
  const type = face.geomType as string;
  if (type === "CONE") return coneOf(face);
  if (type !== "TORUS" && type !== "REVOLUTION_SURFACE") return null;
  let ad: Adaptor | null = null;
  try {
    const a = adaptor(face, true);
    ad = a;
    const [u0, u1, v0, v1] = [a.FirstUParameter(), a.LastUParameter(), a.FirstVParameter(), a.LastVParameter()];
    // rovnoběžka v = konst. je kružnice kolmá na osu; u anuloidu a rotační plochy je u úhel otočení
    const at = (v: number) => circleOf3(xyz(a.Value(u0, v)), xyz(a.Value(u0 + (u1 - u0) / 3, v)), xyz(a.Value(u0 + (2 * (u1 - u0)) / 3, v)));
    const rings = [0.5, 0, 1, 0.25, 0.75].map((k) => at(v0 + (v1 - v0) * k)).filter((x): x is NonNullable<typeof x> => !!x);
    if (!rings.length) return null;
    const big = rings.reduce((m, x) => (x.radius > m.radius ? x : m));
    const out: FaceAxis = { origin: big.center, dir: big.normal, radius: big.radius };
    if (type === "TORUS") {
      // v = 0 vnější, v = π vnitřní rovnoběžka: R + r a R − r (mimo výřez plochy se smí číst, anuloid je celý analytický)
      const full = adaptor(face, false);
      const ring = (v: number) => circleOf3(xyz(full.Value(0, v)), xyz(full.Value(2, v)), xyz(full.Value(4, v)));
      const mid = ring(Math.PI / 2);
      const outer = ring(0);
      if (mid && outer) Object.assign(out, { major: mid.radius, minor: outer.radius - mid.radius });
      full.delete();
    }
    return out;
  } catch (bug0) {
    noteBug(bug0, "w28klikani.faceAxis");
    return null;
  } finally {
    ad?.delete();
  }
}
