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

/**
 * Co si zapamatovat pro další nový výkres: jen volby, které člověk v okně od načtení listu sám změnil. Pohledy, formát a měřítko,
 * které listu vybral `výkres auto` nebo textový příkaz, patří jeho dílu – deska po hřídeli by dostala jen nárys a bokorys a díry
 * by nebylo kde okótovat.
 */
export function rememberOptions<T extends Partial<DrawingOptions>>(stored: T, loaded: Partial<DrawingOptions>, now: Partial<DrawingOptions>): T | null {
  const [a, b] = [portableOptions(loaded) as Record<string, unknown>, portableOptions(now) as Record<string, unknown>];
  const mine = Object.keys({ ...a, ...b }).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  return mine.length ? { ...stored, ...Object.fromEntries(mine.map((k) => [k, b[k]])) } : null;
}

/** volby uložené do vlny 28: pohledy, formát a měřítko v nich mohly zůstat z listu, který si je vybral sám */
export function withoutSheetFit(o: Partial<DrawingOptions>): Partial<DrawingOptions> {
  const r = { ...o };
  for (const k of ["views", "sheet", "scale", "orientation", "isoView", "holeTable"] as const) delete r[k];
  return r;
}
