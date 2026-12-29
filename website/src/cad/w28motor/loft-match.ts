/**
 * Vlna 28 (MO28-21): spárování začátků profilů šablonování.
 *
 * Jádro začátky profilů srovnává samo. U uzavřených hladkých křivek (jedna hrana, jeden vrchol) se u protáhlých
 * a pootočených profilů splete: spojí náběžnou hranu s bokem, plocha se zkroutí a těleso má zlomek objemu – a přitom projde
 * kontrolou platnosti (dva řezy lopatky: 250 cm³ místo 1 885 cm³). Křivky nakreslené od téhož místa a stejným směrem se
 * proto spojí tak, jak jsou.
 */
import type * as r from "replicad";
import type { Vec3 } from "../types";

const QUARTERS = [0, 0.25, 0.5, 0.75];

/** jednohranné profily, které začínají na odpovídajícím místě a jdou stejným směrem */
export function matchedCurves(wires: r.Wire[]): boolean {
  if (wires.length < 2 || !wires.every((w) => w.isClosed && w.edges.length === 1 && w.edges[0].geomType === "BSPLINE_CURVE")) return false;
  const rays = wires.map((w) => {
    const pts = Array.from({ length: 24 }, (_, i) => {
      const p = w.pointAt(i / 24);
      return [p.x, p.y, p.z] as Vec3;
    });
    const c = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
    return QUARTERS.map((q) => {
      const d = pts[q * 24].map((v, k) => v - c[k]);
      const l = Math.hypot(...d) || 1;
      return d.map((v) => v / l);
    });
  });
  // sousední řezy: součet přes čtvrtiny obvodu; jednotlivá čtvrtina u tenkého profilu míří skoro do těžiště a nic neříká
  return rays.every((R, i) => {
    if (!i) return true;
    const dots = R.map((d, q) => d.reduce((s, v, k) => s + v * rays[i - 1][q][k], 0));
    return dots[0] > Math.SQRT1_2 && dots[2] > Math.SQRT1_2 && dots.reduce((a, b) => a + b, 0) > 2;
  });
}
