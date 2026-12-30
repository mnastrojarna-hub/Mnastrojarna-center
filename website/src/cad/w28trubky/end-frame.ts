import type { Vec3 } from "../types";
import { segFrames, type Frame, type TubePath } from "./path";

/** rám konce: d = VEN z trubky, x a y průřezu beze změny (u začátku tedy levotočivý – jen pro body) */
export function endFrame(path: TubePath, roll: number, side: "a" | "b"): Frame {
  const fr = segFrames(path, roll);
  const f = side === "a" ? fr[0] : fr[fr.length - 1];
  return side === "a" ? { ...f, d: f.d.map((x) => -x) as Vec3 } : f;
}
