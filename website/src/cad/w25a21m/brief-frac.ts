/**
 * Vlna 25 kolo 15 (A21, stopa a21m – ověření kola 14, kap. 2 (4)): ZLOMKY A PROCENTA ve změně rozměru.
 *
 * „Increase the hole diameter by 25 %“ se dřív četlo jako +25 mm (Ø10 → Ø35: správný model Ø12,5 BLOKOVÁNO), „Desku zkrátit
 * o čtvrtinu“, „um ein Drittel“, „by a quarter“ se nečetly vůbec. Teď je to násobná změna (`SetChange` s `mul`, stará hodnota
 * jako u „X bude N“ – w25a21f/brief-set.ts): zvětšení × (1 + p), zmenšení × (1 − p). Rozměr určí slovo rozměru, díra (průměr),
 * jinak sloveso s pojmenovaným dílem („Desku zkrátit“ = délka, w25a21k/brief-mul.ts kVerbWhat); když ho určit nejde,
 * změna se neztratí – otázka R23 (K POTVRZENÍ), nikdy tiché HOTOVO.
 * „o polovinu“ / „by half“ čte už w25a21k/brief-mul.ts (tam doplněn rozměr ze slovesa).
 * Čisté funkce; napojení jedním řádkem v w25a21h/brief-rel.ts (procenta tam už nejsou „o N mm“).
 */
import type { SetChange, SetWhat } from "../w25a21f/brief-set";
import { kVerbWhat } from "../w25a21k/brief-mul";
import { verbWhat } from "../w25a21j/brief-coord";

/** procenta: „o 25 %“, „by 25 percent“, „um 25 Prozent“ (text bez diakritiky) */
export const PCT = String.raw`(?:%|procent\w*|percent|per\s+cent|prozent)`;
const BY_PCT = new RegExp(String.raw`(?<![\p{L}])(?:o|by|um)\s+(\d+(?:[.,]\d+)?)\s*${PCT}`, "u");
/** zlomky slovy */
const FRACS: [number, RegExp][] = [
  [1 / 4, /(?<![\p{L}])(?:o|by|um)\s+(?:(?:a|one|jednu|eine?n?)\s+)?(?:ctvrtin\w*|quarter|viertel)(?![\p{L}])/u],
  [1 / 3, /(?<![\p{L}])(?:o|by|um)\s+(?:(?:a|one|jednu|eine?n?)\s+)?(?:tretin\w*|third|drittel)(?![\p{L}])/u],
  [1 / 5, /(?<![\p{L}])(?:o|by|um)\s+(?:(?:a|one|jednu|eine?n?)\s+)?(?:petin\w*|fifth|funftel)(?![\p{L}])/u],
];
/** „a third longer“, „o třetinu delší“, „um ein Drittel länger“ – zlomek před srovnávacím tvarem */
const FRAC_CMP: [number, RegExp][] = [
  [1 / 4, /(?<![\p{L}])(?:a\s+quarter|ctvrtin\w*|ein\s+viertel)(?![\p{L}])/u],
  [1 / 3, /(?<![\p{L}])(?:a\s+third|tretin\w*|ein\s+drittel)(?![\p{L}])/u],
];
const UP = /(?<![\p{L}])(?:zvets\w*|zvys\w*|prodlouz\w*|rozsir\w*|prohloub\w*|zesil\w*|navys\w*|increas\w*|enlarg\w*|extend\w*|lengthen\w*|widen\w*|deepen\w*|rais\w*|thicken\w*|vergross\w*|erhoh\w*|verlanger\w*|verbreiter\w*|vertief\w*|verstark\w*)(?![\p{L}])/u;
const DOWN = /(?<![\p{L}])(?:zmens\w*|sniz\w*|zkrat\w*|zuz\w*|zten\w*|zeslab\w*|reduc\w*|decreas\w*|shorten\w*|narrow\w*|lower\w*|verklein\w*|verringer\w*|verkurz\w*|kurz(?:en|e)\w*|reduzier\w*|verschmaler\w*)(?![\p{L}])/u;
/** srovnávací tvar → rozměr a směr */
const CMP: [SetWhat | null, 1 | -1, RegExp][] = [
  ["len", 1, /(?<![\p{L}])(?:longer|langer|delsi)(?![\p{L}])/u],
  ["len", -1, /(?<![\p{L}])(?:shorter|kurzer|kratsi)(?![\p{L}])/u],
  ["width", 1, /(?<![\p{L}])(?:wider|breiter|sirsi)(?![\p{L}])/u],
  ["width", -1, /(?<![\p{L}])(?:narrower|schmaler|uzsi)(?![\p{L}])/u],
  ["thick", 1, /(?<![\p{L}])(?:thicker|dicker|silnejsi|tlustsi)(?![\p{L}])/u],
  ["thick", -1, /(?<![\p{L}])(?:thinner|dunner|tensi|tenci)(?![\p{L}])/u],
  ["depth", 1, /(?<![\p{L}])(?:deeper|tiefer|hlubsi)(?![\p{L}])/u],
  [null, 1, /(?<![\p{L}])(?:larger|bigger|grosser|vetsi)(?![\p{L}])/u],
  [null, -1, /(?<![\p{L}])(?:smaller|kleiner|mensi)(?![\p{L}])/u],
];
const WHAT: [SetWhat, RegExp][] = [
  ["depth", /(?:hloubk|depth|tiefe)/u],
  ["dia", /(?:prumer|diameter|durchmesser|[Ø⌀])/u],
  ["thick", /(?:tloust|thickness|dicke|starke)/u],
  ["len", /(?:delk|length|lange)/u],
  ["width", /(?:sirk|width|breite)/u],
  ["height", /(?:vysk|height|hohe)/u],
];
const HOLE = /(?<![\p{L}])(?:dir[auye]?|dirou|otvor\w*|hole\w*|bore\w*|bohrung\w*|\w+bohrung\w*|loch)(?![\p{L}])/u;

const whatOf = (s: string): SetWhat => {
  const ws = WHAT.filter(([, re]) => re.test(s)).map(([w]) => w);
  return ws.length ? ws[0] : HOLE.test(s) ? "dia" : kVerbWhat(s, verbWhat);
};

/** změny zlomkem / procentem ve větě `s` (bez diakritiky, malými písmeny); `raw` = věta, jak ji napsal uživatel */
export function fracChanges(raw: string, s: string): { at: number; c: SetChange & { mul: number } }[] {
  if (/\d\s*[×x]\s*\d/.test(s)) return []; // rozměry tělesa ve větě – popis, ne změna
  let p: number | null = null;
  let at = -1;
  const bp = BY_PCT.exec(s);
  if (bp) {
    p = Number(bp[1].replace(",", ".")) / 100;
    at = bp.index;
  } else
    for (const [k, re] of FRACS) {
      const m = re.exec(s);
      if (m) {
        p = k;
        at = m.index;
        break;
      }
    }
  const text = raw.trim();
  if (p !== null) {
    const up = UP.test(s);
    const down = DOWN.test(s);
    const cmp = CMP.find(([, , re]) => re.test(s));
    const dir = up !== down ? (up ? 1 : -1) : cmp ? cmp[1] : 0;
    if (!dir) return [{ at, c: { what: "any", to: 0, mul: 1, text } }]; // směr nejasný → otázka (mul 1 nic nemění; resolveSet → setQ)
    const what = cmp?.[0] && !(up || down) ? cmp[0] : whatOf(s);
    return [{ at, c: { what, to: 0, mul: 1 + dir * p, text } }];
  }
  // „a third longer“ (bez předložky)
  for (const [k, re] of FRAC_CMP) {
    const m = re.exec(s);
    const cmp = CMP.find(([, , r]) => r.test(s));
    if (m && cmp) return [{ at: m.index, c: { what: cmp[0] ?? whatOf(s), to: 0, mul: 1 + cmp[1] * k, text } }];
  }
  return [];
}
