/**
 * Vlna 25 kolo 13 (A21, stopa a21j – ověření kola 12, d22 / k15): DVĚ ZMĚNY V JEDNÉ VĚTĚ.
 *
 * „Platte 5 mm dicker und Bohrung um 10 mm nach links.“ – dřív se přečetla jen tloušťka (srovnávací tvar); posun díry
 * bez slovesa („Bohrung um 10 mm nach links“) se nečetl vůbec: model s neposunutou dírou byl HOTOVO a správný model
 * NESHODA. Teď se věta se spojkou (a / i / and / und / sowie / plus) rozdělí na samostatné změny, když má KAŽDÁ část vlastní
 * předmět (díra, deska / rozměr, srovnávací tvar) a číslo – „o 10 mm doprava a o 5 mm nahoru“ (druhá část bez předmětu)
 * se nedělí a zůstane jednou nejasnou změnou (otázka R23). Část „díra o 10 mm doleva“ bez slovesa je v rozdělené větě
 * POSUN (sloveso nese první část věty) – jen se slovem díry, se směrem a bez výchozího bodu („od středu“ = poloha, ne posun).
 * Čisté funkce bez jádra; napojení krátkými řádky v w25a21g/brief-general.ts (moveChanges) a w25a21i/brief-compar.ts.
 */
import { relMove } from "../w25a21i/brief-relmove";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ø/g, "Ø");

const HOLE_N = /(?<![\p{L}])(?:dira|diry|diru|dire|dirou|otvor\w*|vrt\w*|holes?|bores?|bohrung\w*|loch\w*)(?![\p{L}])/u;
/** předmět změny rozměru tělesa: deska / těleso / rozměr / srovnávací tvar */
const BODY_N = /(?<![\p{L}])(?:desk\w*|plech\w*|kvadr\w*|blok\w*|telo|tela|dil\w*|plate|sheet|block|part|body|platte\w*|blech\w*|block\w*|teil\w*|tloust\w*|sirk\w*|delk\w*|vysk\w*|thickness|width|length|height|dicke|breite|lange|hohe|sirsi\w*|uzsi\w*|delsi\w*|kratsi\w*|tlustsi\w*|silnejsi\w*|tensi\w*|tenci\w*|vyssi\w*|nizsi\w*|wider|narrower|longer|shorter|thicker|thinner|higher|taller|lower|breiter\w*|schmaler\w*|langer\w*|kurzer\w*|dicker\w*|starker\w*|dunner\w*|hoher\w*|niedriger\w*|zesil\w*|prodlouz\w*|zkrat\w*|rozsir\w*|zuz\w*)(?![\p{L}])/u;
const MOVE_VERB = /(?<![\p{L}])(?:posun\w*|presun\w*|premist\w*|move\w*|shift\w*|relocat\w*|verschieb\w*|versetz\w*|verleg\w*)/u;
/** výchozí bod („od středu“, „from the edge“, „von der Kante“) – popis polohy, ne posun */
const ANCHOR = /(?<![\p{L}])(?:od|ode|from|von|vom|ab)(?![\p{L}])/u;
const CONJ = /\s*,?\s+(?:a|i|and|und|sowie|plus)\s+(?=\p{L})/u;

/** části věty se spojkou, když má každá vlastní předmět a číslo; jinak celá věta */
export function coordParts(part: string): string[] {
  const xs = part.split(new RegExp(CONJ.source, "gu")).map((x) => x.trim()).filter(Boolean);
  if (xs.length < 2) return [part];
  const own = (x: string) => /\d/.test(x) && (HOLE_N.test(fold(x)) || BODY_N.test(fold(x)));
  return xs.every(own) ? xs : [part];
}

/** část rozdělené věty je posun díry i bez slovesa („Bohrung um 10 mm nach links“, „the hole 5 mm up“) */
export function impliedMove(s: string): boolean {
  const f = fold(s);
  if (!HOLE_N.test(f) || MOVE_VERB.test(f) || ANCHOR.test(f)) return false;
  const r = relMove(f);
  return !!r && r.by !== null;
}

/**
 * části věty pro relativní změnu „o N mm“ (w25a21h/brief-rel.ts): nerozdělená věta = jedna část; v rozdělené větě je část
 * s posunem díry (impliedMove / sloveso posunu) vynechaná; část bez vlastního slovesa změny sdílí sloveso věty (brief-rel.ts)
 */
export function relParts(s: string): { part: string; at: number }[] {
  const ps = coordParts(s);
  if (ps.length < 2) return [{ part: s, at: 0 }];
  const out: { part: string; at: number }[] = [];
  let from = 0;
  for (const p of ps) {
    const at = Math.max(0, s.indexOf(p, from));
    from = at + p.length;
    if (MOVE_VERB.test(fold(p)) || impliedMove(p)) continue;
    out.push({ part: p, at });
  }
  return out;
}

/** rozměr, který nese samo sloveso změny bez slova rozměru („desku zesílit o 3 mm“ = tloušťka); jinak „any“ (otázka R23) */
export function verbWhat(s: string): "thick" | "any" {
  return /(?<![\p{L}])(?:zesil\w*|zeslab\w*|ztens\w*|ztenc\w*|thicken\w*|verstark\w*|aufdick\w*)(?![\p{L}])/u.test(fold(s)) ? "thick" : "any";
}
