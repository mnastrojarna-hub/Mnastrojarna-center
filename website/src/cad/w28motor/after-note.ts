/**
 * MO28-52: poslední úklid po `výkres dokótovat`. Doplněná kóta nebo prodloužená poznámka nad razítkem („Tvar dle 3D modelu ·
 * List 1/1“) se může potkat, i když je na listu volno: nejdřív uhne kóta, potom celá skupina pohledů i s kótami.
 */
import { withAnnotations, type DrawingOptions, type DrawingResult } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { overlapsAll, shiftFromFrame, tightAtFrame } from "../w26vykres/frame-gap";
import { clearHits } from "../w27vykres/clear-hits";

export async function clearAfterNote(
  res: DrawingResult,
  o: Partial<DrawingOptions>,
  anns: readonly DrawingAnnotation[],
  compute: (o: Partial<DrawingOptions>) => Promise<DrawingResult>,
): Promise<{ anns: DrawingAnnotation[]; shift?: [number, number] } | null> {
  const full = withAnnotations(res, [...anns]);
  const n = overlapsAll(full);
  if (!n) return null;
  const moved = clearHits(res, anns);
  const m = moved.some((a, i) => a !== anns[i]) ? overlapsAll(withAnnotations(res, moved)) : n;
  if (!m) return { anns: moved };
  const d = shiftFromFrame(full);
  if (d) {
    const old = o.viewShift ?? [0, 0];
    const shift: [number, number] = [old[0] + d[0], old[1] + d[1]];
    const r = await compute({ ...o, viewShift: shift });
    if (!(r.issues ?? []).some((x) => x.level === "error" || x.kind === "sheet-fit" || x.kind === "view-lost") && r.scaleValue === res.scaleValue) {
      const f = withAnnotations(r, [...anns]);
      if (overlapsAll(f) < m && tightAtFrame(f).length <= tightAtFrame(full).length) return { anns: [...anns], shift };
    }
  }
  return m < n ? { anns: moved } : null;
}
