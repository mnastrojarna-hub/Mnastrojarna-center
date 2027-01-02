/** Zpřesnění hran neplatného tělesa (w28audit/heal.ts) – načte se, až když přesná kontrola nějaké těleso odmítne. */
import type * as r from "replicad";
import { countSub, exactCheck, solidsVolume } from "../check";
import { refinePcurves } from "../formats/step-pcurves";
import { noteBug } from "../w28hlaseni/quiet";
import { snapTouchPoints } from "./step-snap";

type Shape = r.Shape3D;
const VOLUME = 1e-7;

export function repair(s: r.AnyShape): Shape | null {
  const volume = solidsVolume(s);
  const faces = countSub(s, "FACE");
  const tries: (() => r.AnyShape | null | undefined)[] = [() => refinePcurves(s, undefined, { touch: true })?.shape, () => refinePcurves(s, undefined, { tolSkip: 0 })?.shape, () => snapTouchPoints(s).shape];
  for (const make of tries) {
    try {
      const out = make();
      if (!out) continue;
      if (exactCheck(out).valid && countSub(out, "FACE") === faces && Math.abs(solidsVolume(out) - volume) <= VOLUME * Math.max(1, Math.abs(volume))) return out as Shape;
      out.delete();
    } catch (bug) {
      noteBug(bug, "heal.repair");
    }
  }
  return null;
}
