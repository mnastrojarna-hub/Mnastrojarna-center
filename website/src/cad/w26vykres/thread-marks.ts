/** Vlna 26 (A2): závity dokumentu pro kreslení podle ISO 6410-1 (cad/w26vykres/threads.ts) – díl i komponenty sestavy v jejich umístění. */
import { flattenAssembly, transformPoint } from "../assembly";
import { threadByName } from "../defaults";
import { holeDrillD } from "../hole-spec";
import { placementOf } from "../placements";
import { threadOfFeature } from "../thread-spec";
import type { Axis, CadDoc, Feature, Vec3 } from "../types";
import type { ThreadMark } from "./threads";

const AX: Record<Axis, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function partMarks(doc: CadDoc): ThreadMark[] {
  return doc.features.flatMap((f): ThreadMark[] => {
    if (f.suppressed) return [];
    const th = threadOfFeature(f);
    if (th) {
      const pl = placementOf({ id: f.id, position: th.position, axis: th.axis, dirDef: th.dirDef, positionRef: th.positionRef } as Parameters<typeof placementOf>[0]);
      const minor = (th.t.d - 1.082532 * th.t.pitch) / 2;
      return [{ r: (th.internal ? th.t.tap : th.t.d) / 2, R: th.internal ? th.t.d / 2 : minor, internal: th.internal, len: th.length, ...(pl ? { p: pl.position, a: pl.dir } : {}) }];
    }
    const h = f as Extract<Feature, { type: "hole" }>;
    if (h.type !== "hole" || h.kind !== "tapped") return [];
    const t = threadByName(h.thread);
    if (!t) return [];
    const a = h.dirDef?.kind === "vector" ? unit(h.dirDef.v) : h.dirDef ? null : AX[h.axis];
    return [{ r: holeDrillD(h) / 2, R: t.d / 2, internal: true, len: h.threadDepth ?? 0, ...(a ? { p: h.position, a } : {}) }];
  });
}

export function threadMarksOf(doc: CadDoc): ThreadMark[] {
  if (doc.kind !== "assembly") return partMarks(doc);
  const memo = new Map<CadDoc, ThreadMark[]>();
  return flattenAssembly(doc).flatMap((leaf) => {
    if (leaf.hidden || leaf.comp.source.kind !== "part") return [];
    const src = leaf.comp.source.doc;
    let ms = memo.get(src);
    if (!ms) memo.set(src, (ms = partMarks(src)));
    return ms.flatMap((m) => {
      if (!m.p || !m.a) return [];
      const p = transformPoint(leaf.placement, m.p);
      const q = transformPoint(leaf.placement, [m.p[0] + m.a[0], m.p[1] + m.a[1], m.p[2] + m.a[2]]);
      return [{ ...m, p, a: unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]) }];
    });
  });
}
