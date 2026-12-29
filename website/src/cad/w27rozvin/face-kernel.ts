/** Vlna 27 (RZ27-04) – operace jádra `unroll`: z vybraných ploch modelu data pro rozvin (obrys v souřadnicích plochy, síť). */
import * as r from "replicad";
import { tr } from "../i18n";
import { buildDoc } from "../build";
import { shapeOfDoc } from "../asm-kernel";
import type { CadDoc, Vec2, Vec3 } from "../types";
import { v3 } from "./geom";
import { unrollFaces, type FaceData, type FaceUnroll, type UnrollData } from "./face-flat";

/* eslint-disable @typescript-eslint/no-explicit-any -- OCCT vazby */

/** části tvaru včetně opakování (hrana švu je v drátu dvakrát, pokaždé s jinou křivkou v ploše; `iterTopo` ji vrátí jednou) */
function explore(oc: any, s: unknown, kind: "WIRE" | "EDGE"): any[] {
  const E = oc.TopAbs_ShapeEnum;
  const x = new oc.TopExp_Explorer(s, E[`TopAbs_${kind}`], E.TopAbs_SHAPE);
  const out: any[] = [];
  for (; x.More(); x.Next()) out.push(r.downcast(x.Current()));
  x.delete();
  return out;
}
/** kužel z bodů plochy (vazba gp_Cone v jádře chybí): poloměr v počátku, poloviční úhel, orientace soustavy */
function coneOf(ad: any): { radius: number; semi: number; direct: boolean } {
  const P = (u: number, v: number): Vec3 => {
    const q = ad.Value(u, v);
    const o: Vec3 = [q.X(), q.Y(), q.Z()];
    q.delete();
    return o;
  };
  const [v0, v1] = [ad.FirstVParameter(), ad.LastVParameter()];
  const at = (v: number) => {
    const [a, b, q] = [P(0, v), P(Math.PI, v), P(Math.PI / 2, v)];
    const c = v3.mul(v3.add(a, b), 0.5);
    return { c, x: v3.sub(a, c), y: v3.sub(q, c) };
  };
  const [A, B] = [at(v0), at(v1)];
  const big = v3.len(A.x) > v3.len(B.x) ? A : B;
  const X = v3.unit(big.x);
  const [ra, rb] = [v3.dot(A.x, X), v3.dot(B.x, X)];
  const semi = Math.asin(Math.max(-1, Math.min(1, (rb - ra) / (v1 - v0))));
  const axis = v3.sub(B.c, A.c);
  return { radius: ra - v0 * Math.sin(semi), semi, direct: v3.dot(v3.cross(big.x, big.y), axis) > 0 };
}

export async function unrollData(doc: CadDoc, faces: number[]): Promise<UnrollData> {
  const body = doc.kind === "assembly" ? await shapeOfDoc(doc) : (await buildDoc(doc)).body;
  if (!body) throw new Error(tr("Rozvin plochy: model nemá žádné těleso."));
  const oc = r.getOC() as any;
  const all = (body as r.Shape3D).faces;
  const pick = faces.map((i) => all[i] ?? (() => { throw new Error(tr("Rozvin plochy: plocha F{0} v modelu není (ploch je {1})", i + 1, all.length)); })());
  const comp = r.makeCompound(pick.map((f) => f.clone())); // makeCompound své části uvolní
  const [lo, hi] = comp.boundingBox.bounds as [Vec3, Vec3];
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const out = pick.map((f, k): FaceData => {
    const ad = new oc.BRepAdaptor_Surface(f.wrapped, true);
    try {
      const type = f.geomType as string;
      const reversed = f.wrapped.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED;
      const d: FaceData = { face: faces[k], type, reversed, area: r.measureArea(f), loops: [] };
      if (type === "CYLINDRE") {
        const c = ad.Cylinder();
        d.radius = c.Radius();
        d.direct = c.Position().Direct();
      } else if (type === "CONE") {
        Object.assign(d, coneOf(ad));
      } else if (type === "PLANE") d.direct = ad.Plane().Position().Direct();
      if (type === "CYLINDRE" || type === "CONE" || type === "PLANE") {
        for (const w of explore(oc, f.wrapped, "WIRE")) {
          const segs: Vec2[][] = [];
          for (const e of explore(oc, w, "EDGE")) {
            const c = new oc.BRepAdaptor_Curve2d(e, f.wrapped);
            const [a, b] = [c.FirstParameter(), c.LastParameter()];
            const N = 256;
            const pts: Vec2[] = [];
            for (let i = 0; i <= N; i++) {
              const q = c.Value(a + ((b - a) * i) / N);
              pts.push([q.X(), q.Y()]);
              q.delete();
            }
            c.delete();
            if ((e as any).Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED) pts.reverse();
            segs.push(pts);
          }
          d.loops.push(segs);
        }
      }
      return d;
    } finally {
      ad.delete();
    }
  });
  // síť vybraných ploch společně: sousední plochy mají na hraně stejné body
  const m = comp.mesh({ tolerance: Math.max(0.002, size / 2000), angularTolerance: 0.12 });
  return { size, faces: out, mesh: { vertices: Float32Array.from(m.vertices), normals: Float32Array.from(m.normals), triangles: Uint32Array.from(m.triangles), groups: m.faceGroups.map((g) => [g.start, g.count] as [number, number]) } };
}

/** operace jádra: celý výpočet běží tady (worker / vlákno CLI), aby okno aplikace při zplošťování nestálo */
export const unrollOfDoc = async (doc: CadDoc, faces: number[], o: { t?: number; k?: number; sheet?: [number, number] } = {}): Promise<FaceUnroll> => unrollFaces(await unrollData(doc, faces), o);
