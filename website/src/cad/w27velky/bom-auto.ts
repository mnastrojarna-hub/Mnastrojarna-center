/**
 * Vlna 27 (MG27-06): kusovník a pozice `výkres auto` u sestavy, jejíž kusovník se na list pohledů nevejde. 262 dílů by na listu
 * znamenalo stovky odkazů přes sebe a pohledy zmenšené na 1:200 kvůli tabulce. Sestava s podsestavami proto dostane pozice po
 * podsestavách (díly uvádějí výkresy podsestav), bez podsestav jde dlouhý kusovník na samostatný list. Ruční volba platí.
 */
import type { DrawingExtras } from "../drawing-agent";
import type { DrawingOptions } from "../drawing";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { hasSubs, levelExtras, type BomLevel } from "../w26podsestavy/bom-level";

/** nejvíc pozic a řádků kusovníku, které ještě patří na jeden list s pohledy */
export const ONE_SHEET_ROWS = 60;

export type BomAuto = { /** nová úroveň kusovníku a pozic */ level?: BomLevel; /** kusovník na samostatný list */ sheet?: true; log: string[] };

export function bomAuto(doc: Pick<CadDoc, "kind" | "components">, o: Partial<DrawingOptions>, x: Pick<DrawingExtras, "bom" | "balloons" | "level" | "atLevel"> | undefined): BomAuto {
  const out: BomAuto = { log: [] };
  if (doc.kind !== "assembly") return out;
  const rows = (q: Partial<DrawingOptions>) => levelExtras(x, q).bom?.length ?? 0;
  const parts = rows(o);
  let n = parts;
  if (n > ONE_SHEET_ROWS && !o.bomLevel && hasSubs(doc)) {
    const subs = rows({ bomLevel: "subs" });
    if (subs && subs < n) {
      out.level = "subs";
      n = subs;
      out.log.push(tr("  kusovník a pozice po podsestavách ({0} řádků): {1} dílů by se na jeden list čitelně nevešlo. Díly uvádějí výkresy podsestav; po dílech: výkres kusovník díly", subs, parts));
    }
  }
  if (n > ONE_SHEET_ROWS && o.bomTable !== false && !(o.bomPlace && o.bomPlace !== "auto")) out.sheet = true;
  return out;
}
