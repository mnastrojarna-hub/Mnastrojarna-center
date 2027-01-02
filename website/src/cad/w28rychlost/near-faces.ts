/**
 * LT28-12: nejjemnější síť hrubé fáze jen na plochách, které se mohou potkat. Trup a křídlo dlouhé desítky metrů dělí u kořene
 * 4 mm; síť celých dílů, která to prokáže, trvala 5–10 s na dvojici, přitom rozhodují tři čtyři plochy z osmdesáti.
 *
 * Důkaz oddělení: 1. dvojice ploch s oddělenými obálkami se protnout nemohou, 2. ostatní mají sítě dál než součet odchylek →
 * povrchy těles se neprotínají, 3. každá skořepina má bod prokazatelně vně druhého tělesa → žádné neleží v druhém. Cokoli
 * neprokázaného rozhodne síť celého dílu nebo přesný průnik jako dřív.
 */
import * as r from "replicad";
import { buildPairMesh, meshDistance, pointInside, type PairMesh, type RelM, type Vec3 } from "../pair-mesh";
import { noteBug } from "../w28hlaseni/quiet";

/* eslint-disable @typescript-eslint/no-explicit-any -- vazby OCCT bez typů */
type Box = [Vec3, Vec3];
/** díl dvojice: síť celého tělesa (hrubší úroveň) a síť jedné plochy (pořadí v tělese) s jemnější odchylkou */
export type Side = { body: r.Shape3D; whole: PairMesh; mesh: (face: unknown, index: number) => PairMesh | null };

const apart = (a: Box, b: Box, by: number) => [0, 1, 2].some((k) => a[0][k] - by > b[1][k] || b[0][k] - by > a[1][k]);
/** obálka kvádru po převodu `p → R·p + t` */
function moved([lo, hi]: Box, R: ArrayLike<number>, t: ArrayLike<number>): Box {
  const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
  const h = [0, 1, 2].map((k) => (hi[k] - lo[k]) / 2);
  const out = [0, 1, 2].map((i) => {
    const m = R[3 * i] * c[0] + R[3 * i + 1] * c[1] + R[3 * i + 2] * c[2] + t[i];
    const w = Math.abs(R[3 * i]) * h[0] + Math.abs(R[3 * i + 1]) * h[1] + Math.abs(R[3 * i + 2]) * h[2];
    return [m - w, m + w];
  });
  return [out.map((x) => x[0]) as Vec3, out.map((x) => x[1]) as Vec3];
}

function faceBoxes(body: r.Shape3D): { face: any; index: number; box: Box }[] {
  const oc = r.getOC() as any;
  const ex = new oc.TopExp_Explorer(body.wrapped, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  const out: { face: any; index: number; box: Box }[] = [];
  try {
    for (; ex.More(); ex.Next()) {
      const face = ex.Current();
      const b = new oc.Bnd_Box();
      oc.BRepBndLib.Add(face, b, false); // podle geometrie, ne podle sítě: obálka plochu vždy obsahuje
      const whole = b.IsVoid() || b.IsOpen();
      const [p, q] = whole ? [null, null] : [b.CornerMin(), b.CornerMax()];
      out.push({ face, index: out.length, box: whole ? [[-Infinity, -Infinity, -Infinity], [Infinity, Infinity, Infinity]] : [[p.X(), p.Y(), p.Z()], [q.X(), q.Y(), q.Z()]] });
      for (const x of [p, q, b]) x?.delete();
    }
  } finally {
    ex.delete();
  }
  return out;
}

/** skořepina (souvislá část sítě) každého vrcholu; vrcholy na společné hraně ploch leží v témže bodě */
function shells(M: PairMesh): { of: (v: number) => number; list: Map<number, number[]> } {
  const n = M.pos.length / 3;
  const up = Int32Array.from({ length: n }, (_, i) => i);
  const of = (v: number): number => {
    while (up[v] !== v) v = up[v] = up[up[v]];
    return v;
  };
  const at = new Map<string, number>();
  const used: number[] = [];
  const seen = new Uint8Array(n);
  for (const v of M.tri) {
    if (seen[v]) continue;
    seen[v] = 1;
    used.push(v);
    const k = `${M.pos[3 * v]},${M.pos[3 * v + 1]},${M.pos[3 * v + 2]}`;
    const w = at.get(k);
    if (w === undefined) at.set(k, v);
    else up[of(v)] = of(w);
  }
  for (let i = 0; i < M.tri.length; i += 3) for (const k of [1, 2]) up[of(M.tri[i + k])] = of(M.tri[i]);
  const list = new Map<number, number[]>();
  for (const v of used) (list.get(of(v)) ?? list.set(of(v), []).get(of(v))!).push(v);
  return { of, list };
}

/** má každá skořepina `M` bod, který leží prokazatelně vně tělesa `o`? (`back`: poloha `M` v souřadnicích `o`) */
function outside(M: PairMesh, o: PairMesh, back: RelM): boolean {
  const pad = M.err + o.err;
  const put = (v: number): Vec3 => [0, 1, 2].map((i) => back[3 * i] * M.pos[3 * v] + back[3 * i + 1] * M.pos[3 * v + 1] + back[3 * i + 2] * M.pos[3 * v + 2] + back[9 + i]) as Vec3;
  const { of, list } = shells(M);
  const tris = new Map<number, number>();
  for (const [root, all] of list) {
    if (all.some((v) => put(v).some((x, k) => x < o.box[0][k] - pad || x > o.box[1][k] + pad))) continue;
    // celá v obálce druhého dílu (stojina pod křídlem): krajní trojúhelníky, které jsou od něj dál než odchylky sítí
    if (!tris.size) for (let i = 0; i < M.tri.length; i++) tris.set(M.tri[i], Math.floor(i / 3));
    const far = [0, 1, 2].flatMap((k) => [1, -1].map((s) => all.reduce((a, v) => (s * M.pos[3 * v + k] > s * M.pos[3 * a + k] ? v : a), all[0])));
    const ok = far.some((v) => {
      const t = tris.get(v)!;
      const p = [0, 1, 2].flatMap((i) => put(M.tri[3 * t + i]));
      return of(v) === root && pointInside(o, put(v)) === false && meshDistance(o, buildPairMesh(p, [0, 1, 2], 0), [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], pad, undefined, 2 * pad) > pad;
    });
    if (!ok) return false;
  }
  return true;
}

/** nejmenší prokázaná vzdálenost povrchů (sítě minus odchylky); null = nerozhodnuto. `m` = poloha B v souřadnicích A */
export function nearFacesGap(a: Side, b: Side, m: RelM): { d: number; lb: number } | null {
  const made: { face: { delete(): void } }[] = [];
  try {
    const t = [m[9], m[10], m[11]];
    const inv = [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
    const back = [...inv, ...[0, 1, 2].map((i) => -(inv[3 * i] * t[0] + inv[3 * i + 1] * t[1] + inv[3 * i + 2] * t[2]))];
    const pad = a.whole.err + b.whole.err;
    const grown = (M: PairMesh): Box => [M.box[0].map((x) => x - M.err) as Vec3, M.box[1].map((x) => x + M.err) as Vec3];
    const A = faceBoxes(a.body);
    made.push(...A);
    const B = faceBoxes(b.body).map((f) => ({ ...f, box: moved(f.box, m, t) }));
    made.push(...B);
    const [boxA, boxB] = [grown(a.whole), moved(grown(b.whole), m, t)];
    const nearA = A.filter((f) => !apart(f.box, boxB, pad));
    const nearB = B.filter((f) => !apart(f.box, boxA, pad));
    const mesh = new Map<unknown, PairMesh | null>();
    const of = (s: Side, f: { face: unknown; index: number }) => {
      let x = mesh.get(f);
      if (x === undefined) mesh.set(f, (x = s.mesh(f.face, f.index)));
      return x;
    };
    let [d, lb] = [Infinity, Infinity];
    for (const f of nearA)
      for (const g of nearB) {
        if (apart(f.box, g.box, pad)) continue;
        const [x, y] = [of(a, f), of(b, g)];
        if (!x || !y) return null;
        const gap = meshDistance(x, y, m, x.err + y.err, undefined, 2 * (x.err + y.err));
        if (!(gap > x.err + y.err)) return null;
        d = Math.min(d, gap);
        lb = Math.min(lb, gap - x.err - y.err);
      }
    if (!outside(a.whole, b.whole, back) || !outside(b.whole, a.whole, m)) return null;
    return { d: Math.min(d, pad), lb: Math.min(lb, pad) };
  } catch (bug0) {
    noteBug(bug0, "near-faces");
    return null;
  } finally {
    for (const f of made) f.face.delete();
  }
}
