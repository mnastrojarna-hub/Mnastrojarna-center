/**
 * Vlna 26: nový list si pamatuje volby posledního výkresu (promítání, skryté hrany, kusovník…), ale řezy, detaily,
 * posuny pohledů a funkční rozměry patří ke konkrétnímu modelu – na výkrese jiného dílu by zůstaly viset (nález z menu:
 * „Řez A–A: pohled Shora není na listu“ na hřídeli po výkresu desky, detail pak dostal písmeno B).
 */
import type { DrawingOptions } from "../drawing";

const MODEL_BOUND = [
  "section", "sectionIn", "cuts", "brokenOut", "breaks", "breakScale", "details", "aux", "models", "rotation", "viewShift", "viewOpts", "isoAt", "isoNote", "askTitle",
  "dimPads", "rowPads", "dimRoom", "dimRoomMin", "dimFunctional", "smartGen", "smartOff", "genEdit", "balloonViews", "bomOnly", "holeTableView",
] as const satisfies readonly (keyof DrawingOptions)[];

/** volby listu bez toho, co patří ke konkrétnímu modelu */
export function portableOptions(o: Partial<DrawingOptions>): Partial<DrawingOptions> {
  const r = { ...o };
  for (const k of MODEL_BOUND) delete r[k];
  return r;
}
