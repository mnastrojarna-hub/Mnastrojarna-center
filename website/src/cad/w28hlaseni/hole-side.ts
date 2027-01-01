/**
 * Díra zadaná na spodní (levé, přední) straně dílu bez směru: „díra 12 skrz v 0 20 20 osa X“ vrtá proti ose, tedy z tělesa ven,
 * a nic neodebere. Když před bodem není vůbec žádný materiál, míní se dovnitř – díra se otočí a protokol to řekne.
 * Staví se jen u souřadnice 0 a menší (typický zápis), aby řady děr s plnými souřadnicemi neztratily rychlost.
 */
import { docBeforeHoles } from "../w28rychlost/hole-base";
import type { CadDoc, Feature, Vec3 } from "../types";

type Hole = Extract<Feature, { type: "hole" }>;
const EPS = 1e-6;

/** souřadnice bodů díry podél osy; null = směr zadaný, nebo poloha není daná čísly */
function along(f: Hole): number[] | null {
  if (f.dirDef || f.flip || f.bothWays || (f as { positionRef?: unknown }).positionRef) return null;
  const k = f.axis === "X" ? 0 : f.axis === "Y" ? 1 : 2;
  if (!f.points?.length) return [f.position[k]];
  const out: number[] = [];
  for (const q of f.points) {
    if (q.kind !== "xyz") return null;
    out.push(q.p[k]);
  }
  return out;
}

/** má se díra otočit dovnitř tělesa? `bbox` = obálka tělesa před dírou (volá se jen, když na ní záleží) */
export async function drillsOutward(doc: CadDoc, f: Hole, bbox: (d: CadDoc) => Promise<[Vec3, Vec3] | null>): Promise<boolean> {
  const at = along(f);
  if (!at || !at.every((v) => v <= EPS)) return false;
  const b = await bbox(docBeforeHoles(doc, f));
  const k = f.axis === "X" ? 0 : f.axis === "Y" ? 1 : 2;
  return !!b && at.every((v) => v <= b[0][k] + 1e-4);
}
