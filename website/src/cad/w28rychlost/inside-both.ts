/**
 * LT28-20: síť dlouhé přímkové plochy mezi křivkami (panel potahu 4 m) se od plochy odchýlí víc, než jádro slíbí, a odhad ze
 * sítí pak hlásí průnik s podélníkem, který leží 1 mm pod potahem. Než se dvojice označí za nevyhodnotitelnou, zeptáme se jádra
 * na několik nejhlubších bodů: leží-li aspoň jeden opravdu uvnitř obou těles, podezření platí.
 */
import * as r from "replicad";
import type { RelM } from "../pair-mesh";
import type { Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

/* eslint-disable @typescript-eslint/no-explicit-any */
/** bod leží v tělese nebo na něm */
function holds(body: r.AnyShape, p: Vec3): boolean {
  const oc = r.getOC() as any;
  const v = r.makeVertex(p);
  let d: any;
  try {
    d = new oc.BRepExtrema_DistShapeShape(v.wrapped, body.wrapped);
    return !d.IsDone() || d.Value() < 1e-6;
  } finally {
    d?.delete();
    v.delete();
  }
}

/** aspoň jeden z bodů (souřadnice A) leží v A i v B (B v poloze `m` vůči A); selhání jádra = ano */
export function insideBoth(a: r.AnyShape, b: r.AnyShape, m: RelM, pts: readonly Vec3[]): boolean {
  try {
    return pts.some((p) => {
      const w = [p[0] - m[9], p[1] - m[10], p[2] - m[11]];
      const q = [0, 1, 2].map((k) => m[k] * w[0] + m[3 + k] * w[1] + m[6 + k] * w[2]) as Vec3;
      return holds(a, p) && holds(b, q);
    });
  } catch (bug0) {
    noteBug(bug0, "inside-both");
    return true;
  }
}
