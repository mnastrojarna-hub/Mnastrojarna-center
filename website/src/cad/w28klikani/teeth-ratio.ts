/**
 * MO28-110: převod vazby Ozubená kola z počtu zubů. Výchozí poměr se bral z poloměrů vybraných ploch; na kuželovém kole jde vybrat
 * jen díra, takže pár 24 / 48 zubů s dírami Ø40 a Ø200 nabídl poměr 5 místo 2. Obsahuje-li díl prvek kola, platí jeho zuby.
 */
import { flattenLeaves } from "../asm-flatten";
import type { CadDoc, ComponentSource, MateRef } from "../types";

/** hřeben, rohatka, drážkování a cykloidní kotouč převod zub na zub nemají */
const TEETH: Record<string, string> = { spur: "z", helical: "z", herringbone: "z", internal: "z", bevel: "z", cycloid: "z", sprocket: "z", pulley: "z", worm: "z1", wormwheel: "z" };

/** počet zubů (chodů) jediného kola v dílu; víc kol na jednom dílu = nevíme, které zabírá */
export function teethOf(source: ComponentSource | undefined): number | null {
  if (source?.kind !== "part") return null;
  const gears = source.doc.features.filter((f) => f.type === "ext" && f.ext.startsWith("gear.") && !f.suppressed);
  const f = gears[0];
  if (gears.length !== 1 || f.type !== "ext") return null;
  const kind = f.ext.slice(5);
  const data = (f.data ?? {}) as Record<string, unknown>;
  const z = Number(data[kind === "hypoid" ? (data.member === "wheel" ? "z2" : "z1") : (TEETH[kind] ?? "")]);
  return Number.isFinite(z) && z >= 1 ? z : null;
}

/** otáčky A : otáčky B = zuby B : zuby A; null = některý díl není ozubené kolo */
export function teethRatio(doc: CadDoc, a: MateRef | undefined, b: MateRef | undefined): number | null {
  if (!a || !b) return null;
  const leaves = flattenLeaves(doc);
  const [za, zb] = [a, b].map((r) => teethOf(leaves.find((l) => l.id === (r.leaf ?? r.compId))?.comp.source));
  return za && zb ? Math.round((zb / za) * 1e9) / 1e9 : null;
}
