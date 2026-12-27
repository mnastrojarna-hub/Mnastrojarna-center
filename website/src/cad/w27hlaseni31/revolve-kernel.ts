/**
 * Vlna 27: je těleso rotační kolem jedné osy? Hranice složená jen z ploch, jejichž každá normála míjí osu ve směru natočení
 * (válec, kužel, koule, anuloid a rovina kolmá na osu – souosé), se natočením kolem osy nemění: na kružnici kolem osy by se
 * vnitřek a vnějšek vystřídal jen přes plochu napříč natočení a žádná taková není. Stačí proto projít plochy, ne jejich ořez.
 * Drážka pro pero, příčná díra, závit nebo šestihran = null.
 */
import { getOC } from "replicad";
import type { Vec3 } from "../types";

/* eslint-disable @typescript-eslint/no-explicit-any */
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cache = new Map<string, { c: Vec3; u: Vec3 } | null>();

export function revolveAxis(key: string, shape: { wrapped: unknown }): { c: Vec3; u: Vec3 } | null {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let out: { c: Vec3; u: Vec3 } | null = null;
  try {
    out = compute(shape);
  } catch {
    out = null;
  }
  if (cache.size >= 4000) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}

function compute(shape: { wrapped: unknown }): { c: Vec3; u: Vec3 } | null {
  const oc = getOC() as any;
  const T = oc.GeomAbs_SurfaceType;
  const allowed = [T.GeomAbs_Plane, T.GeomAbs_Cylinder, T.GeomAbs_Cone, T.GeomAbs_Sphere, T.GeomAbs_Torus, T.GeomAbs_SurfaceOfRevolution];
  const ads: any[] = [];
  const exp = new oc.TopExp_Explorer(shape.wrapped, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  const p = new oc.gp_Pnt();
  const du = new oc.gp_Vec();
  const dv = new oc.gp_Vec();
  try {
    let axis: { c: Vec3; u: Vec3; r: number } | null = null;
    for (; exp.More(); exp.Next()) {
      const ad = new oc.BRepAdaptor_Surface(oc.TopoDS.Face(exp.Current()), true);
      ads.push(ad);
      const t = ad.GetType();
      if (!allowed.includes(t)) return null;
      if (t !== T.GeomAbs_Cylinder) continue;
      const g = ad.Cylinder();
      const ax = g.Axis();
      const l = ax.Location();
      const d = ax.Direction();
      const r = g.Radius() as number;
      if (!axis || r > axis.r) axis = { c: [l.X(), l.Y(), l.Z()], u: [d.X(), d.Y(), d.Z()], r };
      for (const x of [d, l, ax, g]) x.delete();
    }
    if (!axis) return null;
    for (const ad of ads) {
      const [u1, u2, v1, v2] = [ad.FirstUParameter(), ad.LastUParameter(), ad.FirstVParameter(), ad.LastVParameter()] as number[];
      if (![u1, u2, v1, v2].every(Number.isFinite)) return null;
      for (const fu of [0.13, 0.41, 0.77])
        for (const fv of [0.19, 0.53, 0.86]) {
          ad.D1(u1 + (u2 - u1) * fu, v1 + (v2 - v1) * fv, p, du, dv);
          const n = cross([du.X(), du.Y(), du.Z()], [dv.X(), dv.Y(), dv.Z()]);
          const nl = Math.hypot(...n);
          if (nl < 1e-12) continue; // vrchol kužele / pól koule
          const w = cross(axis.u, [p.X() - axis.c[0], p.Y() - axis.c[1], p.Z() - axis.c[2]]);
          // posuv bodu plochy při natočení o 1 rad napříč plochou [mm]
          if (Math.abs(dot(n, w)) / nl > 1e-6) return null;
        }
    }
    return { c: axis.c, u: axis.u };
  } finally {
    for (const x of [...ads, p, du, dv, exp]) x.delete();
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */
