/**
 * NA28-02: šev uzavřené plochy (koule, válec, kužel, anuloid) je jen čára, kde jádro plochu „sešilo“ – skutečná hrana tam
 * není. V jedné ploše se vyskytuje dvakrát. Z čar modelu na obrazovce se vynechává; v tělese i v číslování hran zůstává.
 */
import * as r from "replicad";
import { quiet } from "../w28hlaseni/quiet";

const CLOSED = new Set(["CYLINDRE", "CONE", "SPHERE", "TORUS", "REVOLUTION_SURFACE", "EXTRUSION_SURFACE", "BSPLINE_SURFACE", "BEZIER_SURFACE", "OFFSET_SURFACE", "OTHER_SURFACE"]);
type OC = {
  TopExp_Explorer: new (s: unknown, a: unknown, b: unknown) => { More(): boolean; Next(): void; Current(): unknown; delete(): void };
  TopAbs_ShapeEnum: Record<string, unknown>;
};

/** otisky (hashCode) švových hran tělesa */
export function seamHashes(shape: r.AnyShape): Set<number> {
  const oc = r.getOC() as unknown as OC;
  const out = new Set<number>();
  const faces = (shape as r.Shape3D).faces;
  for (const f of faces) {
    if (!CLOSED.has(f.geomType as string)) continue;
    const seen = new Set<number>();
    const ex = new oc.TopExp_Explorer(f.wrapped, oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    for (; ex.More(); ex.Next()) {
      const e = new r.Edge(ex.Current() as never);
      const h = e.hashCode;
      if (seen.has(h)) out.add(h);
      seen.add(h);
    }
    ex.delete();
  }
  return out;
}

/** čáry modelu bez švů; bez švů vrací původní pole */
export function withoutSeams(shape: r.AnyShape, lines: Float32Array, edgeGroups: Int32Array): { lines: Float32Array; edgeGroups: Int32Array } {
  try {
    const seams = seamHashes(shape);
    if (!seams.size) return { lines, edgeGroups };
    const edges = (shape as r.Shape3D).edges;
    const keep: number[] = [];
    /** pól koule nebo vrchol kužele – „hrana“ nulové délky */
    const dot = (s: number, n: number) => {
      for (let k = (s + 1) * 3; k < (s + n) * 3; k++) if (Math.abs(lines[k] - lines[k - 3]) > 1e-6) return false;
      return true;
    };
    for (let i = 0; i + 2 < edgeGroups.length; i += 3) if (!seams.has(edges[edgeGroups[i + 2]]?.hashCode) && !dot(edgeGroups[i], edgeGroups[i + 1])) keep.push(i);
    const total = keep.reduce((n, i) => n + edgeGroups[i + 1], 0);
    const L = new Float32Array(total * 3);
    const G = new Int32Array(keep.length * 3);
    let at = 0;
    keep.forEach((i, k) => {
      const [s, n, id] = [edgeGroups[i], edgeGroups[i + 1], edgeGroups[i + 2]];
      L.set(lines.subarray(s * 3, (s + n) * 3), at * 3);
      G.set([at, n, id], k * 3);
      at += n;
    });
    return { lines: L, edgeGroups: G };
  } catch (e) {
    return quiet(e, "seams.withoutSeams", { lines, edgeGroups });
  }
}
