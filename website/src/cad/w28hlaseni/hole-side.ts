/**
 * Díra zadaná na spodní (levé, přední) straně dílu bez směru: „díra 12 skrz v 0 20 20 osa X“ vrtá proti ose, tedy z tělesa ven,
 * a nic neodebere. Když před bodem není vůbec žádný materiál, míní se dovnitř – díra se otočí a protokol to řekne.
 * Staví se jen u souřadnice 0 a menší (typický zápis), aby řady děr s plnými souřadnicemi neztratily rychlost; výš jen tam, kde
 * pod bodem podle rozměrů kvádrů a válců nic není (LT28-19: čelo válce začínajícího na Z 700 – díra dřív mířila ven).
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

/** nejnižší souřadnice přidaných kvádrů a válců v ose k; jiný přidávaný prvek = neznámá (null) */
function lowest(doc: CadDoc, k: number): number | null {
  let lo = Infinity;
  for (const g of doc.features) {
    if (g.suppressed || ("mode" in g && (g.mode === "cut" || g.mode === "intersect")) || g.type === "hole") continue;
    if (("positionRef" in g && g.positionRef) || ("dirDef" in g && g.dirDef)) return null;
    if (g.type === "box") lo = Math.min(lo, g.position[k] - (g.centered && k < 2 ? g.size[k] / 2 : 0), g.position[k] + (g.size[k] < 0 ? g.size[k] : 0));
    else if (g.type === "cylinder" || g.type === "tube") lo = Math.min(lo, g.position[k] - ("XYZ"[k] === g.axis ? Math.max(0, -g.height) : g.type === "tube" ? g.outer / 2 : g.radius));
    // pole se opírá o prvek výš; zaoblení, sražení a skořepina obálku dolů neposunou (díra do čela válce po zaoblení jinde na
    // dílu dřív mířila ven a nic neodebrala); bod pod obálkou stejně rozhodne stavba
    else if (g.type === "pattern" || g.type === "fillet" || g.type === "chamfer" || g.type === "shell") continue;
    else return null;
  }
  return Number.isFinite(lo) ? lo : null;
}

/** má se díra otočit dovnitř tělesa? `bbox` = obálka tělesa před dírou (volá se jen, když na ní záleží) */
export async function drillsOutward(doc: CadDoc, f: Hole, bbox: (d: CadDoc) => Promise<[Vec3, Vec3] | null>): Promise<boolean> {
  const at = along(f);
  const k = f.axis === "X" ? 0 : f.axis === "Y" ? 1 : 2;
  if (!at) return false;
  if (!at.every((v) => v <= EPS)) {
    const lo = lowest(doc, k);
    if (lo === null || !at.every((v) => v <= lo + 1e-4)) return false;
  }
  const b = await bbox(docBeforeHoles(doc, f));
  return !!b && at.every((v) => v <= b[0][k] + 1e-4);
}
