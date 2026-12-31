/**
 * MO28-83: přesný objem, plocha a setrvačnost velkého dílu z postupu (disk se zámky lopatek má 2 000 ploch). Odhad ze sítě byl
 * vedle až o 0,17 %. Rovinu a válec změří jádro hned; volná plocha stojí kolem 1–2 ms, proto díl se stovkami volných ploch
 * (ozubené kolo se 200 zuby) dál dostane rychlý odhad s příznakem a přesnou hodnotu řekne `měřit těleso`.
 */
import * as r from "replicad";
import { BIG_FACES } from "../mesh-budget";
import type { UnitInertia } from "../types";
import { noteBug } from "../w28hlaseni/quiet";
import { kernelInertia } from "./inertia";
import { splineMass } from "./spline-mass";

/** meze: ploch celkem, volných ploch */
export const EXACT_MASS = { faces: 10 * BIG_FACES, free: 500 };
const CHEAP: ReadonlySet<string> = new Set(["PLANE", "CYLINDRE", "CONE", "SPHERE", "TORUS"]);

export function exactAffordable(faces: readonly r.Face[]): boolean {
  if (faces.length > EXACT_MASS.faces) return false;
  let free = 0;
  for (const f of faces) if (!CHEAP.has(f.geomType) && ++free > EXACT_MASS.free) return false;
  return true;
}

/** `null` = nejde změřit, nebo nesedí se sítí o víc než 2 % (vadná plocha v jádře) – platí odhad ze sítě */
export function exactMass(body: r.AnyShape, mesh: number): { volume: number; area: number; inertia: UnitInertia } | null {
  const near = (v: number) => Math.abs(v - mesh) <= 0.02 * Math.abs(mesh);
  try {
    const fine = splineMass(body);
    if (fine) return near(fine.volume) ? fine : null;
    const vp = r.measureShapeVolumeProperties(body as r.Shape3D);
    const inertia = kernelInertia(vp.wrapped);
    return near(vp.volume) && inertia ? { volume: vp.volume, area: r.measureArea(body as r.Shape3D), inertia } : null;
  } catch (bug0) {
    noteBug(bug0, "big-mass.exactMass");
    return null;
  }
}
