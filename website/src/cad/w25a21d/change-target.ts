/**
 * Vlna 25 kolo 7 (A21, stopa a21d – bod 4): ZMĚNA BEZ Ø („místo 40 bude 42“, „40 → 42“, „statt 40 neu 42“) nesmí přepsat
 * všechna čísla 40 zadání (tloušťku, polohu, hloubku i průměr naráz). Platí jen pro rozměr, kterého se věta týká:
 *
 *  1) slovo ve větě určí druh rozměru: hloubka → hloubka díry; poloha / rozteč / od hrany → poloha; tloušťka / výška /
 *     délka / šířka → rozměr tělesa; průměr / otvor / díra → průměr díry (jako změna s Ø); název dílu (deska) → rozměr tělesa,
 *  2) bez slova: druh, ve kterém číslo v zadání JE (jediný druh → ten),
 *  3) číslo je ve více druzích (nebo dvakrát v rozměrech tělesa „40 × 40 × 10“) → NEJEDNOZNAČNÉ: verdikt zkusí každý výklad,
 *     model, který odpovídá některému z nich, není NESHODA, ale K POTVRZENÍ s otázkou, kterého rozměru se změna týká.
 * Čisté funkce bez jádra.
 */

export type ChangeTarget = "dia" | "len" | "depth" | "pos";

const DEPTH = /\b(?:hloubk\w*|hl|depth|deep|tief\w*)\b/;
const POS = /\b(?:poloh\w*|pozic\w*|position\w*|souradn\w*|roztec(?!n)\w*|pitch|spacing|abstand\w*|lage|od\s+hran\w*|from\s+(?:the\s+)?edge\w*|vom\s+rand)\b/;
const LEN = /\b(?:tloust\w*|vysk\w*|delk\w*|sirk\w*|thick\w*|height|length|width|dick\w*|hohe|lange|breite|stran\w*|side)\b/;
const DIA = /\b(?:prumer\w*|diameter|durchmesser|dia)\b/;
const HOLE = /\b(?:dira|diry|diru|dir|otvor\w*|vrt\w*|holes?|bores?|bohrung\w*|loch\w*)\b/;
const PART = /\b(?:desk\w*|plat\w*|kvadr\w*|blok\w*|block\w*|kotouc\w*|disc|disk|scheibe|telo|body|korper)\b/;

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** druh rozměru podle slov věty změny (null = věta druh neuvádí) */
export function targetOfSentence(sentence: string): ChangeTarget | null {
  const s = fold(sentence);
  if (DEPTH.test(s)) return "depth";
  if (POS.test(s)) return "pos";
  if (LEN.test(s)) return "len";
  if (DIA.test(s) || HOLE.test(s)) return "dia";
  if (PART.test(s)) return "len";
  return null;
}
