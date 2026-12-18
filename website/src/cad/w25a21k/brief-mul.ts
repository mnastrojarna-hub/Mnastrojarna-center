/**
 * Vlna 25 kolo 14 (A21, stopa a21k – ověření kola 13 e08 / e09 / c05 / c06): NÁSOBNÁ ZMĚNA ROZMĚRU slovy.
 *
 * „Make the hole twice as deep“, „Průměr díry zmenšit na polovinu“, „doppelt so tief“, „dvojnásobná hloubka“, „Hloubku díry
 * zdvojnásobit“, „halbieren“, „Halve the diameter“, „verdreifachen“, „three times as deep“, „auf halbe Dicke“, „two thirds“ –
 * dřív se nečetly vůbec (věta bez čísla), model se starým rozměrem byl falešně HOTOVO. Teď je to změna „X bude stará × k“
 * (`SetChange` s násobkem `mul`): starou hodnotu určí w25a21f/brief-set.ts stejně jako u „X bude N“; když ji určit nejde,
 * změna se neztratí – otázka R23 (K POTVRZENÍ), nikdy tiché HOTOVO.
 * Druhý díl: výběr díry podle přívlastku věty („střední díru“, „středový otvor“, „central bore“, „Mittelbohrung“) – změna
 * průměru se týká středové díry, ne všech skupin děr (T05: příruba se středovým otvorem a 4× Ø10).
 * Čisté funkce; napojení jedním řádkem v w25a21h/brief-rel.ts a w25a21f/brief-set.ts.
 */
import type { SetChange, SetWhat } from "../w25a21f/brief-set";
import type { BriefHole } from "../w25a21/brief-facts";

export type MulChange = SetChange & { mul: number };

/** násobky (text bez diakritiky, malými písmeny) */
const MULS: [number, RegExp][] = [
  [2 / 3, /(?<![\p{L}])(?:two\s+thirds|dve\s+tretiny|zwei\s+drittel)(?![\p{L}])/u],
  [1 / 3, /(?<![\p{L}])(?:one\s+third|a\s+third|tretin[auy]|ein\s+drittel)(?![\p{L}])/u],
  [3, /(?<![\p{L}])(?:three\s+times|3\s*times|thrice|tripl\w*|verdreifach\w*|dreimal|dreifach\w*|ztrojnasob\w*|trojnasob\w*|trikrat)(?![\p{L}])/u],
  [2, /(?<![\p{L}])(?:twice|two\s+times|2\s*times|doubl\w*|verdoppel\w*|doppelt\w*|zweimal|zweifach\w*|zdvojnasob\w*|dvojnasob\w*|dvakrat)(?![\p{L}])/u],
  [0.5, /(?<![\p{L}])(?:half|halve\w*|halbier\w*|halbe[nrs]?|halb|(?:na|do)\s+polovin\w*|napul|polovicn\w*)(?![\p{L}])/u],
];
/** „o polovinu“ + sloveso: zmenšit o polovinu = × 0,5, zvětšit o polovinu = × 1,5 */
const BY_HALF = /(?<![\p{L}])(?:o|by|um)\s+(?:polovin\w*|half|die\s+halfte)(?![\p{L}])/u;
const UP = /(?<![\p{L}])(?:zvets\w*|zvys\w*|prodlouz\w*|rozsir\w*|prohloub\w*|zesil\w*|increas\w*|enlarg\w*|extend\w*|lengthen\w*|widen\w*|deepen\w*|vergross\w*|erhoh\w*|verlanger\w*|vertief\w*)(?![\p{L}])/u;
const DOWN = /(?<![\p{L}])(?:zmens\w*|sniz\w*|zkrat\w*|zuz\w*|zten\w*|reduc\w*|decreas\w*|shorten\w*|narrow\w*|verklein\w*|verringer\w*|verkurz\w*|reduzier\w*)(?![\p{L}])/u;
/** rozměr věty – pořadí: hloubka, průměr, tloušťka, délka, šířka, výška */
const WHAT: [SetWhat, RegExp][] = [
  ["depth", /(?:hloub|hlubok|depth|deep|tief)/u],
  ["dia", /(?:prumer|diameter|durchmesser|[Ø⌀])/u],
  ["thick", /(?:tloust|thick|dick|starke|silnejs|silen)/u],
  ["len", /(?:delk|delsi|length|long|lang)/u],
  ["width", /(?:sirk|sirsi|width|wide|breit)/u],
  ["height", /(?:vysk|vyssi|height|high|tall|hoch|hoh)/u],
];
const HOLE = /(?<![\p{L}])(?:dir[auye]?|dirou|otvor\w*|hole\w*|bore\w*|bohrung\w*|loch)(?![\p{L}])/u;
/** sloveso / srovnání, bez něhož slovo násobku změnou není („v polovině délky“ je poloha) */
const CHANGE = /(?<![\p{L}])(?:make|machen|mach|udel\w*|zmen\w*|change\w*|ander\w*|so|as|tak|jako|auf|na|do|o|by|um)(?![\p{L}])|(?:halve|halbier|verdoppel|verdreifach|zdvojnasob|ztrojnasob|doubl|tripl)\w*/u;

/** násobné změny ve větě `s` (bez diakritiky, malými písmeny); `raw` = věta, jak ji napsal uživatel */
export function mulChanges(raw: string, s: string): { at: number; c: MulChange }[] {
  if (/\d\s*[×x]\s*\d/.test(s)) return []; // rozměry tělesa ve větě – popis, ne násobná změna
  let mul: number | null = null;
  let at = -1;
  const bh = BY_HALF.exec(s);
  if (bh && (UP.test(s) || DOWN.test(s)) && !(UP.test(s) && DOWN.test(s))) {
    mul = UP.test(s) ? 1.5 : 0.5;
    at = bh.index;
  } else
    for (const [k, re] of MULS) {
      const m = re.exec(s);
      if (m) {
        mul = k;
        at = m.index;
        break;
      }
    }
  if (mul === null || !CHANGE.test(s)) return [];
  const ws = WHAT.filter(([, re]) => re.test(s)).map(([w]) => w);
  const what: SetWhat = ws.length ? ws[0] : HOLE.test(s) ? "dia" : kVerbWhat(s, () => "any"); // kolo 15 (a21m): „Desku prodloužit o polovinu“ = délka
  return [{ at, c: { what, to: 0, mul, text: raw.trim() } }];
}

const CENTER = /(?<![\p{L}])(?:stred\w*|uprostred|central\w*|centre|center|middle|mittel\w*|zentral\w*|mittig)/u;
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** díry, kterých se změna průměru týká: přívlastek „střední / central / Mittel-“ vybere středové díry, jinak všechny */
export function pickHoles<T extends Pick<BriefHole, "center" | "pos" | "pcr">>(text: string, hs: readonly T[]): T[] {
  if (!CENTER.test(fold(text))) return [...hs];
  const c = hs.filter((h) => h.center);
  return c.length ? c : [...hs];
}

/**
 * rozměr nesený samotným slovesem relativní změny bez slova rozměru („Desku zkrátit o 10 mm“ = délka, „widen the plate by
 * 10 mm“ = šířka; jen s pojmenovaným dílem); jinak `fallback` (w25a21j/brief-coord.ts verbWhat – zesílit = tloušťka, jinak otázka)
 */
export function kVerbWhat(s: string, fallback: (s: string) => SetWhat): SetWhat {
  const f = fold(s);
  // bez předmětu („Prodloužit o 10 mm.“) zůstává otázkou (kolo 11, h08) – sloveso nese rozměr jen u pojmenovaného dílu
  if (!/(?<![\p{L}])(?:desk\w*|plech\w*|dil\w*|kvadr\w*|hranol\w*|plate\w*|part\w*|block\w*|bar\w*|platte\w*|bauteil\w*|teil\w*|block\w*|leist\w*|lista\w*|listu|tyc\w*)(?![\p{L}])/u.test(f)) return fallback(s);
  if (/(?<![\p{L}])(?:zkrat\w*|prodlouz\w*|shorten\w*|lengthen\w*|verkurz\w*|verlanger\w*|kurz(?:en|er)\w*)(?![\p{L}])/u.test(f)) return "len";
  if (/(?<![\p{L}])(?:rozsir\w*|zuz\w*|widen\w*|narrow\w*|verbreiter\w*|verschmaler\w*)(?![\p{L}])/u.test(f)) return "width";
  return fallback(s);
}
