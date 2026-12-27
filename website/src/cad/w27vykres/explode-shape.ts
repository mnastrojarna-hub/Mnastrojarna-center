/** Rozložená sestava jako tvar jádra (vlna 27): tělesa sdílejí geometrii, mění se jen jejich poloha – průmět i pozice pak jdou běžnou cestou. */
import * as r from "replicad";
import { compoundOf } from "../build";
import type { BalloonItem } from "../drawing";
import type { Vec3 } from "../types";
import { occsOf } from "../w27velky/parts";
import { explodeOffsets, moveBox, type Box3, type ExplodeOpt } from "./explode";

type Shape = r.Shape3D;
export type ExplodedShape = { shape: Shape; items: BalloonItem[]; trails: [Vec3, Vec3][] };
type Oc = { gp_Trsf: new () => { SetTranslationPart: (v: unknown) => void; delete(): void }; gp_Vec: new (x: number, y: number, z: number) => { delete(): void }; TopLoc_Location: new (t: unknown) => { delete(): void } };

const memo = new WeakMap<object, { key: string; v: ExplodedShape | null }>();

function shift(s: Shape, d: Vec3): Shape {
  const oc = r.getOC() as unknown as Oc;
  const v = new oc.gp_Vec(...d);
  const t = new oc.gp_Trsf();
  t.SetTranslationPart(v);
  const loc = new oc.TopLoc_Location(t);
  const m = (s as unknown as { wrapped: { Moved: (l: unknown, raise: boolean) => unknown } }).wrapped.Moved(loc, false);
  for (const x of [loc, t, v]) x.delete();
  return r.cast(m as never) as unknown as Shape;
}

/** null = není co rozkládat (jediná součást, sestava bez obálek) */
export function explodeShape(shape: Shape, items: readonly BalloonItem[], opt: ExplodeOpt): ExplodedShape | null {
  const key = JSON.stringify([opt.pct, opt.axis ?? "", items.map((i) => [i.pos, i.boxes ?? i.bbox])]);
  const hit = memo.get(shape);
  if (hit?.key === key) return hit.v;
  const occ = occsOf(shape);
  const solids = occ ? occ.map((o) => o.solid) : ((shape as unknown as { solids?: Shape[] }).solids ?? []);
  const sbox = occ ? occ.map((o) => o.box) : solids.map((s) => s.boundingBox.bounds as Box3);
  // výskyty: obálky položek kusovníku; těleso patří do nejmenší, která ho obsahuje, jinak je výskytem samo
  const all = items.flatMap((it, i) => (it.boxes?.length ? it.boxes : [it.bbox]).map((b, k) => ({ b, i, k })));
  const groups: { b: Box3; i: number; k: number }[] = [...all];
  const vol = (b: Box3) => (b[1][0] - b[0][0]) * (b[1][1] - b[0][1]) * (b[1][2] - b[0][2]);
  const owner = sbox.map((b) => {
    const tol = Math.max(0.05, 0.01 * Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]));
    let best = -1;
    all.forEach((g, n) => {
      if ([0, 1, 2].every((k) => b[0][k] >= g.b[0][k] - tol && b[1][k] <= g.b[1][k] + tol) && (best < 0 || vol(g.b) < vol(all[best].b))) best = n;
    });
    return best >= 0 ? best : groups.push({ b, i: -1, k: -1 }) - 1;
  });
  const used = [...new Set(owner)].sort((x, y) => x - y);
  let v: ExplodedShape | null = null;
  if (used.length > 1) {
    const ex = explodeOffsets(used.map((g) => groups[g].b), opt);
    const at = new Map(used.map((g, n) => [g, ex.off[n]]));
    const out = compoundOf(solids.map((s, n) => shift(s, at.get(owner[n])!)) as never) as unknown as Shape;
    const moved = items.map((it, i): BalloonItem => {
      const boxes = all.flatMap((g, n) => (g.i === i ? [moveBox(g.b, at.get(n) ?? [0, 0, 0])] : []));
      const [lo, hi] = [0, 1].map((e) => [0, 1, 2].map((k) => Math[e ? "max" : "min"](...boxes.map((b) => b[e][k]))) as Vec3);
      return { ...it, boxes, bbox: [lo, hi] };
    });
    v = { shape: out, items: moved, trails: ex.trails };
  }
  memo.set(shape, { key, v });
  return v;
}
