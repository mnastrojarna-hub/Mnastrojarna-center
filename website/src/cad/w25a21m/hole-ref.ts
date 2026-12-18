/**
 * Vlna 25 kolo 15 (A21, stopa a21m – ověření kola 14, kap. 2; HOLD14 u03): DRUHÁ ZMÍNKA TÉŽE DÍRY.
 *
 * „Platte …, Bohrung Ø10 durch bei 45; 30. Die Bohrung Ø10 wird gerieben.“ – věta, která o díře jen něco dodává, se dřív
 * četla jako DALŠÍ díra Ø10 (NESHODA „model 1×, zadání 2×“ u správného modelu). Teď je zmínka bez vlastní polohy, bez počtu,
 * bez slova přidání („další / another / weitere“) a bez jiného údaje (skrz × hloubka) odkazem na díru téhož Ø uvedenou dřív
 * v témže zadání – nepřibývá. Dvě díry téhož Ø s polohami nebo s počtem se dál sčítají.
 * (Věta „Die Bohrung etwas weiter nach außen verschieben.“ už díru nezakládá vůbec: „weiter“ je příslovce, ne „weitere“ –
 * oprava v w25a21i/brief-addhole.ts.) Čistá funkce; napojení jedním řádkem v w25a21/brief-change.ts (sumWithin).
 */
import type { BriefHole } from "../w25a21/brief-facts";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const ADD = /(?<![\p{L}])(?:dals\w*|druh[aouye]\w*|navic|pridat|pridej\w*|jeste\s+jed\w*|additional|another|second|one\s+more|extra|weitere\w*|zweite\w*|zusatzlich\w*|noch\s+ein\w*|nova|novou|new|neue\w*)(?![\p{L}])/u;

/** `h` (pozdější díra téhož Ø v témže zadání) jen odkazuje na dřívější díru `o` */
export function isBackRef(o: BriefHole, h: BriefHole): boolean {
  if (!h.nImplicit || h.pos.length || h.pcr !== undefined || h.sym || h.edge || ADD.test(fold(h.text))) return false;
  if (h.depth !== undefined && (o.depth === undefined || Math.abs(o.depth - h.depth) > 0.011)) return false;
  if (h.through && !o.through) return false;
  return true;
}
