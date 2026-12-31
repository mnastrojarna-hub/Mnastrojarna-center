/** Tvar plochy ze seznamu ploch jádra (`topology`): válec s osou, poloměrem a rozsahem, dutý / plný, obálka. Podklad údajů u ploch (BD28-01). */
import * as r from "replicad";
import { coneOf } from "../w28klikani/face-axis";
import type { EntityInfo } from "../inspect";
import type { Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

export type FaceShape = {
  /** válec nebo kužel: bod osy, jednotkový směr, poloměr (kužel: ve vztažném místě), rozsah podél osy od `o` */
  cyl?: { o: Vec3; d: Vec3; r: number; h: [number, number]; cone?: true; /** true = stěna díry, false = čep */ inner?: boolean };
  box?: [Vec3, Vec3];
};

type Cyl = { Position(): { Direct(): boolean; delete?(): void }; RefRadius?(): number; delete?(): void };

export function faceShape(face: r.Face, info: EntityInfo): FaceShape {
  try {
    const bb = face.boundingBox;
    const [lo, hi] = bb.bounds as [Vec3, Vec3];
    bb.delete?.();
    const out: FaceShape = { box: [[lo[0], lo[1], lo[2]], [hi[0], hi[1], hi[2]]] };
    if (!info.axis || (info.surface !== "CYLINDRE" && info.surface !== "CONE")) return out;
    const { origin: o, dir: d } = info.axis;
    let t0 = Infinity;
    let t1 = -Infinity;
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) {
      const t = (x - o[0]) * d[0] + (y - o[1]) * d[1] + (z - o[2]) * d[2];
      t0 = Math.min(t0, t);
      t1 = Math.max(t1, t);
    }
    const ad = new (r.getOC() as unknown as { BRepAdaptor_Surface: new (f: unknown) => { Cylinder(): Cyl; Cone(): Cyl; delete(): void } }).BRepAdaptor_Surface(face.wrapped);
    const cone = info.surface === "CONE";
    const c = cone ? coneOf(face) : null;
    // normála válce míří od osy (pravotočivý systém), otočená plocha ji má k ose = stěna díry
    const direct = c ? c.direct : ad.Cylinder().Position().Direct();
    out.cyl = { o, d, r: c ? c.radius : info.radius!, h: [t0, t1], ...(cone ? { cone: true as const } : {}), inner: (face.orientation === "backward") === direct };
    ad.delete();
    return out;
  } catch (bug0) {
    noteBug(bug0, "w28bezvykresu.faceShape");
    return {};
  }
}
