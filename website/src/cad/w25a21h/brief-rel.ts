/**
 * Vlna 25 kolo 11 (A21, stopa a21h – falešné HOTOVO ověření kola 10): ZMĚNY ZADÁNÍ, které se dřív nečetly.
 *
 *  - revize bez slovesa „bude“: „Revize: tloušťka 12.“, „Revision: thickness 12.“, „Revision: Dicke 12.“,
 *  - číslo PŘED přídavným jménem rozměru se slovem změny: „make it 12 thick instead“, „make it 60 wide instead“,
 *    „statt dessen 12 mm dick“,
 *  - RELATIVNÍ změna: „Délku prodloužit o 10 mm“, „Šířku zkrátit o 5“, „Increase the length by 10 mm“, „Länge um 10 mm
 *    verlängern“ – nová hodnota = stará hodnota zadání ± N (stará se určí jako u „X bude N“, brief-set.ts); bez slova
 *    rozměru („Prodloužit o 10 mm“) MNCAD nepozná, čeho se týká → otázka (R23), nikdy tichá zelená.
 * Výstup je změna „X bude N“ (`SetChange`), kterou dál zpracuje `w25a21f/brief-set.ts` (napojení jedním řádkem).
 * Čisté funkce bez jádra.
 */
import type { SetChange, SetWhat } from "../w25a21f/brief-set";
import { comparativeChanges } from "../w25a21i/brief-compar";
import { relParts, verbWhat } from "../w25a21j/brief-coord";
import { kVerbWhat, mulChanges } from "../w25a21k/brief-mul";
import { fracChanges, PCT } from "../w25a21m/brief-frac";

const N = String.raw`[Ø⌀]?\s*(\d+(?:[.,]\d+)?)(?![\d])`;
const num = (s: string) => Math.abs(Number(s.replace(",", ".")));
/** slova rozměru (text bez diakritiky) – pořadí jako brief-set.ts */
const WORDS: [SetWhat, string][] = [
  ["thick", String.raw`tloust\w*|sil[aueyo]|thickness|dicke|starke|blechdicke`],
  ["height", String.raw`vysk\w*|height|hohe`],
  ["len", String.raw`delk\w*|length|lange`],
  ["width", String.raw`sirk\w*|width|breite`],
  ["depth", String.raw`hloubk\w*|depth|tiefe`],
  ["dia", String.raw`prumer\w*|diameter|durchmesser`],
];
/** přídavná jména rozměru za číslem („12 thick“, „12 mm dick“) */
const ADJ: [SetWhat, string][] = [
  ["thick", String.raw`thick|dick|stark|tlust\w*|siln\w*`],
  ["width", String.raw`wide|breit`],
  ["len", String.raw`long|lang`],
  ["height", String.raw`high|tall|hoch|vysok\w*`],
  ["depth", String.raw`deep|tief|hlubok\w*`],
];
/** hlavička revize („Revize:“, „Revision:“, „Update:“, „Nachtrag:“) */
const REV = String.raw`revize|revision|revidiert\w*|revised|update[d]?|aktualizac\w*|nachtrag|neu\s*:`;
/** slovo změny ve větě (pro „make it 12 thick instead“) */
const CUE = /(?<![\p{L}])(?:instead|statt\w*|anstatt|misto|namisto|make|machen|change\w*|zmen\w*|oprav\w*|revize|revision|update\w*|anderung\w*|ander\w*)(?![\p{L}])/u;
/** sloveso relativní změny: + zvětšení, − zmenšení */
const REL_UP = String.raw`navys\w*|zesil\w*|thicken\w*|verstark\w*|prodlouz\w*|prodlouzen\w*|zvets\w*|zvetsen\w*|rozsir\w*|zvys\w*|zvysen\w*|increas\w*|extend\w*|lengthen\w*|widen\w*|enlarg\w*|rais\w*|verlanger\w*|vergross\w*|verbreiter\w*|erhoh\w*`;
const REL_DOWN = String.raw`zkrat\w*|zeslab\w*|zten[cs]\w*|zkracen\w*|zmens\w*|zmensen\w*|zuz\w*|sniz\w*|snizen\w*|shorten\w*|reduc\w*|decreas\w*|narrow\w*|lower\w*|verkurz\w*|verklein\w*|verringer\w*|reduzier\w*|verschmaler\w*`;
const BY = String.raw`(?<![\p{L}])(?:o|by|um)\s+${N}(?![.,]\d)(?!\s*${PCT})\s*(?:mm)?(?![\p{L}\d])`; // kolo 15 (a21m): „o 25 %“ není „o 25 mm“; kolo 16b (a21n): ani „o 33,33 %“ (dřív „o 33“ mm)
const HOLE = /(?<![\p{L}])(?:dir[auye]?|dirou|otvor\w*|hole\w*|bore\w*|bohrung\w*|loch)(?![\p{L}])/u;

/** relativní změna: rozdíl (+/−) a rozměr (null = věta rozměr neurčuje) */
export type RelChange = SetChange & { rel: number };

/** další změny „X bude N“ ve větě `s` (bez diakritiky, malými písmeny; `raw` = věta, jak ji napsal uživatel) */
export function extraSetChanges(raw: string, s: string): { at: number; c: SetChange | RelChange }[] {
  const out: { at: number; c: SetChange | RelChange }[] = [];
  const text = raw.trim();
  // „Revize: tloušťka 12“
  for (const [what, w] of WORDS) for (const m of s.matchAll(new RegExp(String.raw`(?<![\p{L}])(?:${REV})\s*:?\s*(?:(?:the|die|der|das)\s+)?(?:${w})(?:\s+[^\d\s.;,:=]{1,14}){0,2}\s*:?\s*(?:=\s*)?${N}`, "gu"))) out.push({ at: m.index!, c: { what, to: num(m[1]), text } });
  // „make it 12 thick instead“, „statt dessen 12 mm dick“
  if (CUE.test(s)) for (const [what, a] of ADJ) for (const m of s.matchAll(new RegExp(String.raw`(?<![\p{L}\d.,])${N}\s*(?:mm\s*)?(?:${a})(?![\p{L}])`, "gu"))) out.push({ at: m.index!, c: { what, to: num(m[1]), text } });
  // relativní změna „prodloužit o 10 mm“, „by 10 mm“, „um 10 mm“
  // kolo 13 (a21j): věta se dvěma změnami („Desku o 3 mm zesílit a díru o 10 mm doprava“) – každá část zvlášť (w25a21j/brief-coord.ts)
  const isUp = (x: string) => new RegExp(String.raw`(?<![\p{L}])(?:${REL_UP})(?![\p{L}])`, "u").test(x);
  const isDown = (x: string) => new RegExp(String.raw`(?<![\p{L}])(?:${REL_DOWN})(?![\p{L}])`, "u").test(x);
  for (const { part: q, at: at0 } of relParts(s)) {
    const vq = isUp(q) || isDown(q) ? q : s; // část bez vlastního slovesa sdílí sloveso věty
    const up = isUp(vq);
    const down = isDown(vq);
    if (up === down) continue;
    const ws = WORDS.filter(([, w]) => new RegExp(String.raw`(?<![\p{L}])(?:${w})`, "u").test(q)).map(([k]) => k);
    const what: SetWhat = ws.length === 1 ? ws[0] : ws.length === 0 && HOLE.test(q) ? "dia" : ws.length === 0 ? kVerbWhat(q, verbWhat) : "any";
    for (const m of q.matchAll(new RegExp(BY, "gu"))) out.push({ at: at0 + m.index!, c: { what, to: 0, rel: (up ? 1 : -1) * num(m[1]), text } });
  }
  out.push(...fracChanges(raw, s)); // kolo 15 (a21m): „o čtvrtinu“, „by 25 %“, „um ein Drittel“
  out.push(...mulChanges(raw, s)); // kolo 14 (a21k): „twice as deep“, „na polovinu“, „halbieren“
  out.push(...comparativeChanges(raw, s)); // kolo 12 (a21i): „o 5 mm širší“, „5 mm breiter“, „5 mm wider“
  return out;
}
