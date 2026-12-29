/**
 * Vlna 26, stopa M1 (M26-08, A15): kruhové pole, jehož kusy se překrývají (šířka × počet > obvod – 16 děr Ø10 na Ø30), se dřív
 * postavilo s ✓, i když z tělesa zbylo mezikruží a jádro zvlášť. Teď ⚠ s podílem překryvu. Malý překryv (drážky a lopatky, které
 * se potkají až u středu – Hirthovo ozubení, křížové drážky) je běžná konstrukce, proto hranice 20 % kusu; přímková řada děr s malou
 * roztečí (vrtaná drážka) se nehlásí vůbec.
 */
import * as r from "replicad";
import { tr } from "../i18n";
import { noteBug } from "../w28hlaseni/quiet";

type Shape = r.Shape3D;
/** nástroje s víc plochami se na překryv neměří (dvě booleovské operace navíc by u lopatek trvaly sekundy) */
const MAX_FACES = 60;
export const OVERLAP_MIN = 0.2;

/** podíl společného objemu dvou sousedních kusů (0 = bez překryvu / nejde spočítat); zdroj už je v tělese, proto jen z nástrojů */
export function overlapShare(tool: Shape, next: (s: Shape) => Shape): number {
  if (tool.faces.length > MAX_FACES) return 0;
  try {
    const whole = r.measureVolume(tool);
    if (!(whole > 1e-6)) return 0;
    return Math.max(0, r.measureVolume(tool.clone().intersect(next(tool.clone())) as Shape)) / whole;
  } catch (bug0) {
    noteBug(bug0, "pole-prekryv.overlapShare");
    return 0; // průnik nešel spočítat – bez hlášky
  }
}

/** ⚠ k postavenému kruhovému poli, nebo null; `count` = kusů včetně zdroje, `split` = kolik těles odebírání přidalo */
export function patternOverlapNote(share: number, count: number, split: number, solids: number): string | null {
  if (share < OVERLAP_MIN) return null;
  const s = tr("sousední kusy pole se překrývají ({0} % kusu): {1} kusů se na obvod nevejde vedle sebe – zmenšete počet nebo šířku kusu, případně zvětšete průměr pole", Math.round(share * 100), count);
  return split > 0 ? s + tr("; díl se tím rozdělil na {0} samostatná tělesa", solids) : s;
}
