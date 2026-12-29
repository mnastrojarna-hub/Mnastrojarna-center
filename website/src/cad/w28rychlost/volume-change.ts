/**
 * Vlna 28 (VE28-09): o kolik ubylo objemu z tělesa po rozdílu. Dřív se kvůli tomu celé těleso integrovalo znovu – u skříně
 * s otvory 0,8 s na každou lopatku, která se jí jen dotýká. Plochy, kterých se rozdíl nedotkl, jsou v obou tělesech tytéž
 * a jejich příspěvky se odečtou; počítají se jen plochy změněné. Nezměnila-li se žádná, je změna přesně nula.
 */
import * as r from "replicad";
import { addFace } from "../w28motor/spline-mass";

/* eslint-disable @typescript-eslint/no-explicit-any -- vazby OCCT bez typů */
const HASH_MAX = 2147483647;

/** plochy tvaru podle otisku jádra */
function facesOf(oc: any, s: any): Map<number, any[]> {
  const out = new Map<number, any[]>();
  const T = oc.TopAbs_ShapeEnum;
  const ex = new oc.TopExp_Explorer(s, T.TopAbs_FACE, T.TopAbs_SHAPE);
  for (; ex.More(); ex.Next()) {
    const f = oc.TopoDS.Face(ex.Current());
    const h = oc.ReplicadShapeHasher.HashCode(f, HASH_MAX) as number;
    (out.get(h) ?? out.set(h, []).get(h)!).push(f);
  }
  ex.delete();
  return out;
}

/** objem(before) − objem(after); `before` a `after` jsou tvary OCCT, z nichž jeden vznikl z druhého (sdílejí nezměněné plochy) */
export function volumeChange(before: any, after: any): number {
  const oc = r.getOC() as any;
  const A = facesOf(oc, before);
  const B = facesOf(oc, after);
  try {
    const only = (x: Map<number, any[]>, y: Map<number, any[]>) => [...x].flatMap(([h, l]) => l.filter((f) => !y.get(h)?.some((g) => g.IsEqual(f))));
    const sum = (l: any[]) => {
      const s = new Float64Array(11);
      for (const f of l) addFace(oc, f, s);
      return s[0];
    };
    return sum(only(A, B)) - sum(only(B, A));
  } finally {
    for (const m of [A, B]) for (const l of m.values()) for (const f of l) f.delete();
  }
}
