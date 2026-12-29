/** Hladká křivka skici (smooth-curve.ts, MO28-13) jako jedna 2D B-spline křivka obrysu v jádře. */
import * as r from "replicad";
import type { Vec2 } from "../types";
import type { SmoothCurve } from "../sketch";
import { smoothPoles } from "./smooth-curve";

/* eslint-disable @typescript-eslint/no-explicit-any */
type OC = any;

/** Přidá do rozkreslené cesty `pen` celou křivku; konce se přitáhnou přesně na navazující úseky (`a`, `b`). */
export function curveTo(pen: r.DrawingPen, c: SmoothCurve, back: boolean, a: Vec2, b: Vec2): r.DrawingPen {
  const oc = r.getOC() as OC;
  const { poles, knots } = smoothPoles(c, back);
  poles[0] = a;
  poles[poles.length - 1] = b;
  const P = new oc.NCollection_Array1_gp_Pnt2d(1, poles.length);
  const K = new oc.NCollection_Array1_double(1, knots.length);
  const M = new oc.NCollection_Array1_int(1, knots.length);
  try {
    poles.forEach((p, i) => {
      const g = new oc.gp_Pnt2d(p[0], p[1]);
      P.SetValue(i + 1, g);
      g.delete();
    });
    knots.forEach((k, i) => {
      K.SetValue(i + 1, k);
      M.SetValue(i + 1, i === 0 || i === knots.length - 1 ? 4 : 2);
    });
    const raw = pen as unknown as { saveCurve(c: r.Curve2D): void; pointer: Vec2 };
    const curve = new oc.Geom2d_BSplineCurve(P, K, M, 3, false);
    // křivka je v bodech plynulá i v zakřivení: jednoduché uzly (dvojné zůstanou jen u zadané tečny uvnitř), jinak by ji
    // jádro bralo jako C1 a skořepina nebo odsazení plochy by selhaly
    for (let i = knots.length - 1; i > 1; i--) curve.RemoveKnot(i, 1, 1e-6);
    raw.saveCurve(new r.Curve2D(curve));
    raw.pointer = b;
    return pen;
  } finally {
    P.delete();
    K.delete();
    M.delete();
  }
}
