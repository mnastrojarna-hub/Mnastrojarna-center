/**
 * Vlna 24, kolo 8 (xb, RES7-XV-PL022-OBLOUK): přesný pás prodloužení ROVINNÉ plochy přes hranu.
 *
 * Proč: `prodloužit plochu E… délka G1|G2` stavělo pás vždy jako B-spline plochu proloženou body (33 bodů podél hrany).
 * U rovinné plochy oříznuté kružnicí (90° oblouk R10) byla hrana pásu jen aproximací kružnice; po sešití s rovinou dostala
 * společná hrana přesnou kružnici roviny a pás (B-spline) se od ní odchyloval víc, než pokryje tolerance → kontrola přesně
 * „NEPLATNÉ 1/9 [pás]“, export ⚠ geom.exact-invalid, zatímco prvek hlásil ✓.
 *
 * Oprava: pokračování roviny tečně (G1) i s křivostí (G2, křivost roviny = 0) je táž rovina. Pás se proto staví přesně na
 * PLOŠE PŮVODNÍ ROVINY (táž geometrie, `makeNewFaceWithinFace`) a ohraničí se:
 *  - samotnou hranou plochy (táž hrana, žádná aproximace),
 *  - ekvidistantou v rovině ve vzdálenosti `length`: kružnice → soustředná kružnice (R ± délka), úsečka → rovnoběžná
 *    úsečka, jiná křivka → křivka proložená posunutými body (body leží v rovině, proložení také),
 *  - dvěma úsečkami ve směru prodloužení na koncích hrany (u uzavřené kružnice mezikruží bez úseček).
 * Pás je pak přesně platný sám i po sešití (obě plochy na téže rovině, společná hrana přesná). Když hrana v rovině neleží
 * nebo by se pás zvrhl (kružnice zmenšená na nulu, uzavřená obecná křivka), vrací null a staví se dosavadní B-spline pás.
 */
import * as r from "replicad";
import { exactCheck } from "./check";
import { interpCurve, V3 } from "./surf-geom";
import type { Vec3 } from "./types";
import { noteBug } from "./w28hlaseni/quiet";

type OC = any;
const oc = (): OC => r.getOC() as OC;
const xyz = (p: { X(): number; Y(): number; Z(): number }): Vec3 => [p.X(), p.Y(), p.Z()];
const vec = (p: Vec3) => new r.Vector(p);

/** rovinný pás nebo null; `pts` = body hrany od začátku do konce (první = začátek hrany), `w` = směr prodloužení v nich */
export function planeStrip(face: r.Face, edge: r.Edge, length: number, pts: { p: Vec3 }[], w: Vec3[]): r.Face | null {
  if (face.geomType !== "PLANE" || pts.length < 3 || pts.length !== w.length || !(length > 0)) return null;
  const o = oc();
  const sa = new o.BRepAdaptor_Surface(face.wrapped, false);
  const ca = new o.BRepAdaptor_Curve(edge.wrapped);
  try {
    const pln = sa.Plane();
    const ax = pln.Axis();
    const n: Vec3 = xyz(ax.Direction());
    const at: Vec3 = xyz(ax.Location());
    const off = (p: Vec3) => Math.abs(V3.dot(V3.sub(p, at), n));
    // hrana musí ležet v rovině plochy (jinak to není rovinné pokračování) a směry prodloužení také
    const scale = Math.max(1, edge.length, length);
    if (pts.some((q) => off(q.p) > 1e-7 * scale)) return null;
    if (w.some((d) => Math.abs(V3.dot(d, n)) > 1e-6)) return null;
    const first = pts[0].p;
    const last = pts[pts.length - 1].p;
    const closed = V3.dist(first, last) < 1e-7 * scale;
    let strip: r.Face | null = null;
    const type = edge.geomType;
    if (type === "CIRCLE") {
      const circ = ca.Circle();
      const c: Vec3 = xyz(circ.Location());
      const R = circ.Radius() as number;
      const dir: Vec3 = xyz(circ.Axis().Direction());
      if (Math.abs(Math.abs(V3.dot(dir, n)) - 1) > 1e-9) return null;
      const sgn = V3.dot(w[0], V3.sub(first, c)) >= 0 ? 1 : -1;
      const R2 = R + sgn * length;
      if (!(R2 > 1e-6 * scale)) return null;
      const far = (p: Vec3): Vec3 => V3.add(c, V3.mul(V3.norm(V3.sub(p, c)), R2));
      if (closed) strip = annulus(face, c, dir, Math.max(R, R2), Math.min(R, R2));
      else {
        const mid = pts[Math.floor(pts.length / 2)].p;
        strip = bounded(face, edge, r.makeThreePointArc(vec(far(first)), vec(far(mid)), vec(far(last))), first, last, far(first), far(last));
      }
    } else if (type === "LINE") {
      if (closed) return null;
      const d = V3.mul(w[0], length);
      strip = bounded(face, edge, r.makeLine(vec(V3.add(first, d)), vec(V3.add(last, d))), first, last, V3.add(first, d), V3.add(last, d));
    } else {
      if (closed) return null;
      const Q = pts.map((q, i) => V3.add(q.p, V3.mul(w[i], length)));
      const t = [0];
      for (let i = 1; i < Q.length; i++) t.push(t[i - 1] + Math.max(1e-9, V3.dist(pts[i].p, pts[i - 1].p)));
      const mk = new o.BRepBuilderAPI_MakeEdge(interpCurve(Q, t));
      try {
        if (!mk.IsDone()) return null;
        strip = bounded(face, edge, new r.Edge(mk.Edge()), first, last, Q[0], Q[Q.length - 1]);
      } finally {
        mk.delete();
      }
    }
    if (!strip) return null;
    // pás musí být přesně platný a mít kladnou plochu – jinak dosavadní B-spline pás
    if (!exactCheck(strip).valid || !(r.measureArea(strip) > 1e-9)) return null;
    return strip;
  } catch (bug0) {
    noteBug(bug0, "surf-plane-strip.planeStrip");
    return null;
  } finally {
    sa.delete();
    ca.delete();
  }
}

/** pás ohraničený hranou plochy, ekvidistantou a úsečkami na koncích – na téže rovině jako plocha */
function bounded(face: r.Face, edge: r.Edge, far: r.Edge, p0: Vec3, p1: Vec3, q0: Vec3, q1: Vec3): r.Face | null {
  const wire = r.assembleWire([edge, r.makeLine(vec(p1), vec(q1)), far, r.makeLine(vec(q0), vec(p0))]);
  return r.makeNewFaceWithinFace(face, wire);
}

/** mezikruží (uzavřená kružnice): vnější kružnice + otvor na téže rovině jako plocha */
function annulus(face: r.Face, c: Vec3, dir: Vec3, outer: number, inner: number): r.Face | null {
  const o = oc();
  const big = r.makeNewFaceWithinFace(face, r.assembleWire([r.makeCircle(outer, vec(c), vec(dir))]));
  const hole = r.assembleWire([r.makeCircle(inner, vec(c), vec(dir))]);
  for (const rev of [true, false]) {
    const mk = new o.BRepBuilderAPI_MakeFace(big.wrapped);
    try {
      mk.Add(rev ? o.TopoDS.Wire(hole.wrapped.Reversed()) : hole.wrapped);
      if (!mk.IsDone()) continue;
      const f = new r.Face(mk.Face());
      if (exactCheck(f).valid && Math.abs(r.measureArea(f) - Math.PI * (outer * outer - inner * inner)) < 1e-6 * outer * outer) return f;
      f.delete();
    } finally {
      mk.delete();
    }
  }
  return null;
}
