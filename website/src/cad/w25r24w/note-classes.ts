/**
 * Vlna 25 kolo 13 (stopa r24w, nález ověření kola 12 A22): výrobní poznámky výkresu, které pravidlo údajů razítka
 * (drawing.note-title-data, drawing-notes-rules.ts) planě blokovalo.
 *
 *  - MĚŘIDLO / PŘÍPRAVEK se slovem povrchu („Verify flatness with surface plate“, „příměrná deska“, „Messplatte“,
 *    „surface gauge“) není povrchová úprava – před rozborem údajů razítka se vyjme;
 *  - OČIŠTĚNÍ spolu se stavem hran („Deburr and clean“, „Entgraten und reinigen“, „Odjehlit a očistit“) je obvyklý
 *    zápis stavu hran po obrobení, ne pokyn pro expedici – v buňce hran ho nepočítáme jako pokyn. Samotné „Očistit“,
 *    „Zabalit“, „Konzervovat“ v buňce dál = pokyn.
 */

/** měřidlo / upínací deska se slovem povrchu */
export const INSPECTION_TOOL = /\b(?:surface\s+(?:plate|table|gauge|gage)s?|granite\s+(?:plate|table)|pr[ií]m[eě]rn\p{L}*\s+desk\p{L}*|m[eě][řr]ic\p{L}*\s+desk\p{L}*|(?:mess|pr[üu]f|anrei(?:ss|ß)|richt)(?:platte|tisch)\p{L}*|oberfl[äa]chenme(?:ss|ß)ger[äa]t\p{L}*)\b/giu;

/** slovo očištění (po složení bez diakritiky, začátek slova) */
const CLEAN = /^(?:clean|reinig|ocist|vycist|cist)/;
/** stav hran v textu (odjehlit, deburr, entgraten, srazit, otupit, break edges) */
const EDGE_WORD = /\b(?:odjehl\w*|odhrot\w*|otupi\w*|srazi\w*|deburr\w*|break\w*\s+(?:all\s+)?(?:sharp\s+)?edges|entgrat\w*|gratfrei|kanten\s+brechen|brechen)\b/i;

/** slova pokynu, která v buňce hran spolu se stavem hran nevadí (očištění); ostatní pokyny vrací beze změny */
export function edgeCellProcessWords(key: string, value: string, words: string[]): string[] {
  if (key !== "edges" || !EDGE_WORD.test(value.normalize("NFD").replace(/[̀-ͯ]/g, ""))) return words;
  return words.filter((w) => !CLEAN.test(w));
}
