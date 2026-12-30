/**
 * Vlna 25 kolo 8 (A21, stopa a21e – ověření kola 7, d08 / k08): anglické zápisy zadání, které se dřív nečetly → planá žlutá
 * („zadání ji nezná“) místo SHODA / NESHODA:
 *  - polohy „at 15,15 and 85,15“, „at 20,20“ (anglicky je čárka oddělovač souřadnic, ne desetinná čárka) → „at 15; 15 and
 *    85; 15“ – tvar, který brief-facts.ts čte jako polohy,
 *  - průměr za číslem „6.6 dia“ → „Ø6.6“,
 *  - počet slovem před Ø / slovem díry: „two Ø6.6 through holes“ → „2× Ø6.6 …“, „zwei Bohrungen“ → „2 Bohrungen“,
 *    „dvě díry“ → „2 díry“; vlna 28: i před závitem „four M8 holes“ → „4× M8 holes“ (dřív se 8 z M8 četlo jako počet).
 * Čistá funkce, zachová vše ostatní (volá brief-normalize.ts před převodem jednotek).
 */

// „ten“ chybí záměrně (česky „ten otvor“ = ukazovací zájmeno, ne 10)
const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, eleven: 11, twelve: 12, sixteen: 16,
  eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, funf: 5, fünf: 5, sechs: 6, acht: 8, zehn: 10, zwolf: 12, zwölf: 12,
  jedna: 1, jeden: 1, dva: 2, dve: 2, dvě: 2, tri: 3, tři: 3, ctyri: 4, čtyři: 4, pet: 5, pět: 5, sest: 6, šest: 6, osm: 8, deset: 10,
};
const HOLE_N = String.raw`(?:holes?|bores?|bohrung\w*|l[oö]cher|d[ií]r[ya]|otvor\w*|děr|der)`;
const WORD_RE = new RegExp(String.raw`(?<![\p{L}\d])(${Object.keys(WORDS).join("|")})\s+(?=([Ø⌀]\s*\d|M\d)|${HOLE_N}(?![\p{L}]))`, "giu");
const N = String.raw`-?\d+(?:\.\d+)?`;
/** „at A,B (and C,D)…“ – jen čísla s desetinnou tečkou (anglický zápis) */
const AT_RE = new RegExp(String.raw`\bat\s+(${N}\s*,\s*${N}(?:\s*(?:,|;|&|and)\s*${N}\s*,\s*${N})*)(?![\d.,]*\d)`, "giu");

/** „6.6 dia“ / „8 mm diameter“ (průměr ZA číslem) → „Ø6.6“ */
const DIA_POST = /(?<![\p{L}\d.,Ø⌀])(\d+(?:[.,]\d+)?)\s*(?:mm\s+)?(?:dia\.?|diameter)(?![\p{L}])/giu;

export function enBrief(text: string): string {
  let s = text.replace(DIA_POST, "Ø$1").replace(WORD_RE, (m, w: string, dia: string | undefined) => {
    const n = WORDS[w.toLowerCase()];
    return n === undefined ? m : dia ? `${n}× ` : `${n} `;
  });
  s = s.replace(AT_RE, (m, list: string) => {
    const pts = [...list.matchAll(new RegExp(String.raw`(${N})\s*,\s*(${N})`, "gu"))].map((p) => `${p[1]}; ${p[2]}`);
    return `at ${pts.join(" and ")}`;
  });
  return s;
}
