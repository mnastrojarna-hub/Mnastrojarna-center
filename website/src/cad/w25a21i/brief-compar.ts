/**
 * Vlna 25 kolo 12 (A21, stopa a21i – vyvrácení ověření kola 11, d03 / k03): RELATIVNÍ ZMĚNA SROVNÁVACÍM TVAREM.
 *
 * „Desku udělat o 5 mm širší“, „Die Platte wird 5 mm breiter“, „Make it 5 mm wider“, „Deska bude o 10 mm kratší“ – nová
 * hodnota = původní hodnota zadání ± N; rozměr určí přídavné jméno (širší / wider / breiter = šířka, delší / kratší / longer /
 * shorter / länger / kürzer = délka, tlustší / silnější / tenčí / thicker / thinner / dicker / dünner = tloušťka, vyšší /
 * nižší / higher / taller / lower / höher / niedriger = výška). Výstup je relativní změna (`RelChange`), kterou dál zpracuje
 * w25a21f/brief-set.ts stejně jako „prodloužit o 10 mm“ (w25a21h/brief-rel.ts – napojení jedním řádkem).
 * Čisté funkce bez jádra.
 */
import type { SetWhat } from "../w25a21f/brief-set";
import type { RelChange } from "../w25a21h/brief-rel";
import { coordParts } from "../w25a21j/brief-coord";

/** přídavné jméno 2. stupně (text bez diakritiky) → rozměr a znaménko */
const COMP: [SetWhat, 1 | -1, string][] = [
  ["width", 1, String.raw`sirsi\w*|wider|breiter\w*`],
  ["width", -1, String.raw`uzsi\w*|narrower|schmaler\w*`],
  ["len", 1, String.raw`delsi\w*|longer|langer\w*`],
  ["len", -1, String.raw`kratsi\w*|shorter|kurzer\w*`],
  ["thick", 1, String.raw`tlustsi\w*|silnejsi\w*|thicker|dicker\w*|starker\w*`],
  ["thick", -1, String.raw`tensi\w*|tenci\w*|thinner|dunner\w*`],
  ["height", 1, String.raw`vyssi\w*|higher|taller|hoher\w*`],
  ["height", -1, String.raw`nizsi\w*|lower|niedriger\w*`],
  // kolo 13 (a21j, ver12 d17 / k13): „Bohrung 3 mm tiefer“, „díra o 2 mm hlubší“, „3 mm deeper“ – hloubka díry
  ["depth", 1, String.raw`hlubsi\w*|deeper|tiefer`],
  ["depth", -1, String.raw`melcsi\w*|melci\w*|shallower|flacher\w*`],
];
const N = String.raw`(\d+(?:[.,]\d+)?)`;

/** relativní změny „o N mm širší“ ve větě `s` (bez diakritiky, malými písmeny); `raw` = věta, jak ji napsal uživatel */
export function comparativeChanges(raw: string, s: string): { at: number; c: RelChange }[] {
  const out: { at: number; c: RelChange }[] = [];
  // „posunout díru o 10 mm výš / higher“ je posun prvku, ne změna rozměru tělesa
  // kolo 13 (a21j): ve větě se dvěma změnami („Platte 5 mm dicker und Bohrung um 10 mm nach links verschieben“) jen část s posunem
  let from = 0;
  for (const p of coordParts(s)) {
    const at0 = Math.max(0, s.indexOf(p, from));
    from = at0 + p.length;
    if (/(?<![\p{L}])(?:posun\w*|presun\w*|move\w*|shift\w*|verschieb\w*|versetz\w*)/u.test(p)) continue;
    for (const [what, sg, w] of COMP)
      for (const m of p.matchAll(new RegExp(String.raw`(?<![\p{L}\d.,])(?:(?:o|by|um)\s+)?${N}\s*(?:mm\s*)?(?:${w})(?![\p{L}])`, "gu")))
        out.push({ at: at0 + m.index!, c: { what, to: 0, rel: sg * Math.abs(Number(m[1].replace(",", "."))), text: raw.trim() } });
  }
  return out;
}
