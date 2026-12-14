/**
 * Vlna 25 kolo 14 (A21, stopa a21k – ověření kola 13, bod 2): úprava textu zadání PŘED čtením údajů. Volá ji
 * `w25a21d/brief-normalize.ts` (jedno místo pro všechny cesty: konzole, CLI, agentní API, řádek JSON dokumentu). Mění jen
 * text, ze kterého se čtou údaje (brief-facts.ts); doslovné zadání v deníku, zprávě a výpisech zůstává, jak ho napsal uživatel.
 *
 *  1) ISO TOLERANCE ZA PRŮMĚREM („Ø42 H7“, „Ø20 h6“, „Ø10 H7/g6“) se z textu údajů vyjme – „Ø42 H7 místo Ø40“ se dřív četlo
 *     jako změna „Ø40 → Ø7“ (číslo třídy tolerance). Toleranci dál porovnává w25a21f/brief-tol.ts z doslovného zadání.
 *  2) ZMĚNA ZÁVITU „…, nachträglich auf M10 ändern“, „změnit na M10“, „change to M10“, „M10 statt M8“, „z M8 na M10“:
 *     jediný závit dřívějšího textu se přepíše na nový a věta změny se vyjme (dřív se M10 četlo jako DRUHÁ díra – správný
 *     model M10 byl NESHODA „M8 ze zadání“).
 *  3) ROZTEČ SOUMĚRNĚ KE STŘEDU: „4 holes … on a 60 × 30 pattern centred on the plate“, „im Rechteck 60 × 30 mittig“ →
 *     „rozteč 60 × 30 souměrně ke středu“ (dřív „centred“ = každá díra ve středu → NESHODA správného modelu).
 *  4) ZMĚNA PRŮMĚRU SLOVY, KTERÉ VZORY NEZNALY: „von Ø40 auf Ø42 aufweiten“, „open the Ø30 bore up to Ø32“, „změnit na Ø42
 *     (dříve Ø40)“ → „změnit z ØA na ØB“; „enlarge the hole to Ø10“, „Mittelbohrung auf Ø42“ → „průměr díry bude 10“.
 *  5) VÍCE ZMĚN V JEDNÉ VĚTĚ („Desku zkrátit o 10 mm a díru zvětšit na Ø12“, „Make the plate 2 mm thinner, move the hole 5 mm
 *     right and enlarge it to Ø10“, „Bohrung um 15 mm nach oben und um 10 mm nach rechts“) → samostatné věty; část bez
 *     předmětu převezme předmět předchozí části, zájmeno („it“, „ji“, „sie“) se nahradí předmětem (díra / deska), posun díry
 *     bez slovesa dostane sloveso posunu.
 *  Prohloubení kapsy („Kapsu prohloubit o 2 mm“) se NEpřepisuje: hloubku kapsy z náčrtu MNCAD neověří; věta zůstane
 *  nepřečtená → K POTVRZENÍ (brief-cue.ts / brief-unread.ts).
 * Čisté funkce, idempotentní (upravený text už vzor nesplní).
 */
import { MATERIAL_RES } from "../w25a21f/brief-material";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/ø/g, "Ø");
const num = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));
const fmt = (v: number) => String(Math.round(v * 1e4) / 1e4).replace(".", ",");

/* ───────────── 1) ISO tolerance za průměrem ───────────── */

/** třída tolerance ISO 286: díra velkými, hřídel malými písmeny; bez M / R / X–Z (závit, poloměr, rozměr „x20“) */
const FIT = String.raw`(?:JS|CD|EF|FG|[A-HJKNPSTUV]|js|cd|ef|fg|[a-hjkmnprstuv])(?:1[0-8]|[1-9])`;
const FIT_AFTER_DIA = new RegExp(String.raw`([Ø⌀]\s*\d+(?:[.,]\d+)?)\s*(?:mm\s*)?${FIT}(?:\s*\/\s*${FIT})?(?![\p{L}\d])`, "gu");

/** „Ø42 H7“ → „Ø42“ (tolerance zůstává v doslovném zadání pro brief-tol.ts) */
export const stripIsoFits = (text: string): string => text.replace(FIT_AFTER_DIA, "$1");

/* ───────────── „in“ jako předložka (palce) ───────────── */

const IN_NOT_UNIT = /^\s+(?:mm\b|millimet\w*|metric|metrisch\w*|\d|steel|stainless|alu\w*|brass|bronze|copper|plastic|pom\b|pa\s?\d|ptfe|peek|titan\w*|cast\b|tool\s+steel|grey|gray|en\s*aw|aisi|stahl|edelstahl|messing)/iu;
/**
 * „80 × 50 × 10 in 1.4301“, „… in S355“, „… in EN AW-5083“, „… in mm“ – „in“ před materiálem, číslem nebo „mm“ není palec
 * (napojení jedním řádkem v w25a21d/brief-units.ts)
 */
export function inIsNotInch(rest: string): boolean {
  if (IN_NOT_UNIT.test(rest)) return true;
  const t = rest.replace(/^\s+/, "");
  return MATERIAL_RES.some((re) => {
    const r = new RegExp(re.source, re.flags.replace("g", "") + "y");
    return r.test(t);
  });
}

/* ───────────── 2) změna závitu ───────────── */

const TH = String.raw`M(\d+(?:[.,]\d+)?(?:\s*[×x]\s*\d+(?:[.,]\d+)?)?)`;
const TH_VERB = /(?<![\p{L}])(?:zmen\w*|uprav\w*|predel\w*|prevest\w*|nahrad\w*|change\w*|switch\w*|convert\w*|modif\w*|make\s+it|ander\w*|umstell\w*|ersetz\w*|aendern|instead|statt|anstatt|misto|namisto)(?![\p{L}])/u;

/** jediný závit textu přepsaný změnou na jiný (věta / část věty změny se vyjme) */
export function threadRetarget(text: string): string {
  // „M10 statt M8“, „M10 místo M8“, „M10 instead of M8“ / „z M8 na M10“, „from M8 to M10“, „von M8 auf M10“
  const pair = new RegExp(String.raw`(?<![\p{L}])${TH}\s+(?:statt|anstatt|anstelle\s+von|místo|namísto|instead\s+of)\s+${TH}(?![\d])|(?<![\p{L}])(?:z|ze|from|von)\s+${TH}\s+(?:na|to|auf)\s+${TH}(?![\d])`, "u").exec(text);
  if (pair) {
    const [to, from] = pair[1] !== undefined ? [pair[1], pair[2]] : [pair[4], pair[3]];
    const out = text.slice(0, pair.index) + `M${to}` + text.slice(pair.index + pair[0].length);
    return out.replace(new RegExp(String.raw`(?<![\p{L}])M${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\d.,])`, "gu"), `M${to}`);
  }
  // „…, nachträglich auf M10 ändern“, „…, změnit na M10“, „Change the thread to M10.“
  const re = new RegExp(String.raw`(,\s*|;\s+|\.\s+|\s+(?:a|and|und)\s+)?([^,.;]*?(?<![\p{L}])(?:na|to|auf|into|in)\s+${TH}(?![\d])[^,.;]*)`, "gu");
  for (const m of text.matchAll(re)) {
    const clause = m[2];
    if (!TH_VERB.test(fold(clause))) continue;
    const to = m[3];
    const before = text.slice(0, m.index!);
    const threads = [...new Set([...before.matchAll(new RegExp(String.raw`(?<![\p{L}])${TH}(?![\d])`, "gu"))].map((x) => x[1]))];
    if (threads.length !== 1 || threads[0] === to) continue;
    const prev = threads[0];
    const head = before.replace(new RegExp(String.raw`(?<![\p{L}])M${prev.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\d.,])`, "gu"), `M${to}`);
    const sep = m[1] && /\./.test(m[1]) ? ". " : "";
    return head + sep + text.slice(m.index! + m[0].length);
  }
  return text;
}

/* ───────────── 3) rozteč souměrně ke středu ───────────── */

const PATTERN = new RegExp(String.raw`(?:(?:on|in|at)\s+an?\s+|(?:na|v|ve)\s+|(?:im|in\s+einem|auf\s+einem)\s+)?(\d+(?:[.,]\d+)?)\s*(?:mm\s*)?[×x*]\s*(\d+(?:[.,]\d+)?)\s*(?:mm\s*)?(?:hole\s+)?(?:pattern|rectangle|grid|square|raster\w*|rastr\w*|obdelnik\w*|obdélník\w*|ctverc\w*|čtverc\w*|rechteck\w*|lochbild\w*|muster|lochmuster|rozteč\w*|roztec\w*)\s*,?\s*(?:centred|centered|central(?:ly)?|symmetric(?:al(?:ly)?)?|mittig|zentriert|symmetrisch|uprostřed|uprostred|souměrně|soumerne|symetricky)\s*(?:(?:on|to|about|auf|zur|zum|na|ke|k|vůči|vuci)\s+)?(?:the\s+|der\s+|dem\s+)?(?:plate|part|block|body|platte|teil|mitte|desce|desky|desku|středu|stredu|centre|center|dílu|dilu)?`, "giu");

/** „on a 60 × 30 pattern centred on the plate“ → „rozteč 60 × 30 souměrně ke středu“ */
export const centredPattern = (text: string): string => text.replace(PATTERN, (_m, a: string, b: string) => `rozteč ${a} × ${b} souměrně ke středu`);

/* ───────────── 4) změna průměru ───────────── */

/** sloveso / slovo změny (i pokyn zákazníka) – po složení diakritiky */
const CHG = String.raw`zmen\w*|zvets\w*|zmens\w*|zvys\w*|sniz\w*|uprav\w*|nahrad\w*|oprav\w*|prevrt\w*|vyvrt\w*|rozsir\w*|rozvrt\w*|vystruz\w*|pokyn\w*|pozadav\w*|request\w*|customer\w*|zakaznik\w*|change\w*|increas\w*|enlarg\w*|reduc\w*|modif\w*|revis\w*|widen\w*|open\w*|bor(?:e|ed|ing)\s+out|ream\w*|replac\w*|ander\w*|anderung\w*|vergross\w*|verklein\w*|erweiter\w*|aufweit\w*|aufbohr\w*|aufreib\w*|ausdreh\w*|ersetz\w*|kunde\w*|\w*wunsch\w*`;
const CHG_RE = new RegExp(String.raw`(?<![\p{L}])(?:${CHG})`, "u");
const DV = String.raw`[Ø⌀]\s*(\d+(?:[.,]\d+)?)`;
const HOLE_W = /(?<![\p{L}])(?:dira|diry|diru|dire|dirou|otvor\w*|vrt\w*|holes?|bores?|bohrung\w*|\w+bohrung\w*|loch\w*)(?![\p{L}])/u;
const CENTER_W = /(?<![\p{L}])(?:stred\w*|uprostred|central\w*|centre|center|middle|mittel\w*|zentral\w*|mittig)/u;

/** „změnit na Ø42 (dříve Ø40)“ / „to Ø42 (previously Ø40)“ / „auf Ø42 (bisher Ø40)“ → „z Ø40 na Ø42“ */
const PREV = new RegExp(String.raw`(?<![\p{L}])(?:na|to|auf)\s+([Ø⌀]\s*\d+(?:[.,]\d+)?)\s*\(\s*(?:drive|dříve|puvodne|původně|predtim|předtím|previously|formerly|was|before|bisher|vorher|fruher|früher|alt)\s*:?\s*([Ø⌀]\s*\d+(?:[.,]\d+)?)\s*\)`, "giu");

/** změna průměru v jedné části věty (bez dvojí změny: „z ØA na ØB“ už čte brief-change.ts) */
function diaChange(part: string, cue: boolean): string {
  const f = fold(part);
  if (!cue && !CHG_RE.test(f)) return part;
  // „ØA … na / to / auf ØB“ (mezi nimi jen slova) – ne „z / from / von ØA“ (to už je změna) a ne roztečná kružnice
  const m = new RegExp(String.raw`([Ø⌀]\s*(\d+(?:[.,]\d+)?))((?:\s+[^\s\d;,.:Ø⌀]{1,16}){0,4})\s+(?:na|to|auf|into)\s+([Ø⌀]\s*(\d+(?:[.,]\d+)?))`, "u").exec(part);
  if (m && !/(?<![\p{L}])(?:z|ze|from|von)\s*$/u.test(fold(part.slice(0, m.index))) && !/roztec|pitch|teilkreis|lochkreis/u.test(fold(m[3])) && num(m[2]) !== num(m[5])) {
    return `${part.slice(0, m.index)}${m[3].trim()} změnit z Ø${m[2]} na Ø${m[5]}${part.slice(m.index + m[0].length)}`;
  }
  // „von Ø40 auf Ø42 aufweiten“ – změna z → na se slovem, které vzory změny neznají: sloveso „změnit“ před „z / von / from“
  const ft = new RegExp(String.raw`(?<![\p{L}])(z|ze|from|von)\s+([Ø⌀]\s*\d+(?:[.,]\d+)?)\s*(?:mm\s+)?(?:na|to|auf)\s+[Ø⌀]\s*\d`, "u").exec(part);
  if (ft && !/(?<![\p{L}])zmenit\s+(?:z|ze|from|von)\s/u.test(f)) return `${part.slice(0, ft.index)}změnit ${part.slice(ft.index)}`;
  // „enlarge the hole to Ø10“, „Mittelbohrung auf Ø42“, „díru zvětšit na Ø12“ – jediný Ø, díra, bez staré hodnoty
  const ds = [...part.matchAll(new RegExp(DV, "gu"))];
  const to = new RegExp(String.raw`(?<![\p{L}])(?:na|to|auf|up\s+to)\s+${DV}`, "u").exec(part);
  if (ds.length === 1 && to && HOLE_W.test(f) && !/(?<![\p{L}])(?:z|ze|from|von)\s+[Ø⌀]/u.test(f) && !/\d\s*(?:[×x]|diry|der|otvoru|holes|bohrungen)/u.test(f) && !/(?<![\p{L}])(?:dals\w*|navic|pridat|add\w*|additional|another|zusatzlich\w*|weitere\w*)(?![\p{L}])/u.test(f) && !/\d\s*;\s*\d/u.test(part)) {
    return `${CENTER_W.test(f) ? "Průměr středové díry" : "Průměr díry"} bude ${to[1]}`;
  }
  return part;
}

/* ───────────── 5) více změn v jedné větě ───────────── */

/** slovo změny části věty (sloveso, srovnávací tvar, směr posunu, násobek, „na / to / auf Ø“) */
const PART_CUE = new RegExp(String.raw`(?<![\p{L}])(?:${CHG}|posun\w*|presun\w*|prodlouz\w*|zkrat\w*|zesil\w*|zeslab\w*|zten\w*|zuz\w*|prohloub\w*|move\w*|shift\w*|lengthen\w*|shorten\w*|extend\w*|thicken\w*|thin\w*|narrow\w*|deepen\w*|lower\w*|rais\w*|add\w*|remov\w*|verschieb\w*|versetz\w*|verlanger\w*|verkurz\w*|verbreiter\w*|verschmaler\w*|vertief\w*|hinzufug\w*|entfern\w*|pridat|odstran\w*|vypust\w*|\w+(?:si|ší)|\w+er|doprava|doleva|vpravo|vlevo|nahoru|dolu|right|left|up|down|rechts|links|oben|unten|twice|double\w*|half|halve\w*|halbier\w*|doppelt|verdoppel\w*|polovin\w*|dvojnasob\w*|zdvojnasob\w*|thick|wide|long|deep|dick|breit|tief)(?![\p{L}])|(?<![\p{L}])(?:na|to|auf)\s+[Ø⌀]?\s*\d|(?<![\p{L}])(?:o|by|um)\s+\d`, "u");
/** zápor změny („jinak nic neměnit“, „rest unchanged“, „sonst unverändert“) – není další změna */
const NEG = /(?<![\p{L}])(?:beze?\s+zmen\w*|nic\s+(?:dalsiho\s+)?nemen\w*|nemen\w*|unchanged|unverandert|nothing\s+else|sonst\s+(?:alles\s+)?gleich|rest\s+as\s+before|zbytek\s+plati|ostatni\s+plati|wie\s+bisher|as\s+before|keep\s+\w+)(?![\p{L}])/u;
type Subj = { kind: "hole" | "body" | "pocket" | "other"; text: string };
const SUBJ: [Subj["kind"], RegExp][] = [
  ["hole", /(?<![\p{L}])(?:the\s+)?(?:d[ií]r[auyeě]|d[ií]rou|otvor\w*|hole|bore|bohrung\w*|\p{L}+bohrung|loch)(?![\p{L}])/iu],
  ["pocket", /(?<![\p{L}])(?:the\s+)?(?:kaps\w*|pocket|tasche)(?![\p{L}])/iu],
  ["body", /(?<![\p{L}])(?:the\s+)?(?:desk[auyeě]|desc[eě]|plech\w*|kvádr\w*|kvadr\w*|blok\w*|plate|sheet|block|part|platte|blech|teil)(?![\p{L}])/iu],
  ["other", /(?<![\p{L}])(?:the\s+)?(?:materi[aá]l\w*|werkstoff|ocel|steel|stahl|thread|z[aá]vit\w*|gewinde\w*|tloušťk\w*|tloustk\w*|šířk\w*|sirk\w*|délk\w*|delk\w*|výšk\w*|vysk\w*|thickness|width|length|height|dicke|breite|länge|lange|höhe|hohe)(?![\p{L}])/iu],
];
const PRON = /(?<![\p{L}])(?:it|ji|jej|ho|sie|es|ihn)(?![\p{L}])/u;
const MOVE_V = /(?<![\p{L}])(?:posun\w*|presun\w*|premist\w*|move\w*|shift\w*|relocat\w*|verschieb\w*|versetz\w*|verleg\w*)/u;
const DIR = /(?<![\p{L}])(?:doprava|vpravo|doleva|vlevo|nahoru|dolu|right|left|up|down|nach\s+(?:rechts|links|oben|unten))(?![\p{L}])/u;
const SPLIT = /\s*,\s+(?=\p{L})|\s+(?:a|and|und|sowie|plus|i)\s+(?=\p{L})/u;

const subjOf = (p: string): Subj | null => {
  for (const [kind, re] of SUBJ) {
    const m = re.exec(p);
    if (m) return { kind, text: m[0].replace(/^the\s+/i, "").trim() };
  }
  return null;
};

/** věta se dvěma a více změnami → samostatné věty (jinak beze změny) */
export function splitChanges(sentence: string): string {
  const body = sentence.replace(/[.!?]\s*$/, "");
  const end = sentence.slice(body.length);
  const raw = body.split(new RegExp(SPLIT.source, "gu"));
  if (raw.length < 2) return sentence;
  const isCue = (p: string) => PART_CUE.test(fold(p)) && !NEG.test(fold(p));
  // část bez slova změny (popis, zápor) patří k předchozí části
  const parts: string[] = [];
  for (const p of raw) {
    if (parts.length && !isCue(p)) parts[parts.length - 1] += `, ${p}`;
    else parts.push(p);
  }
  if (parts.filter(isCue).length < 2) return sentence;
  let cur: Subj | null = null;
  const out = parts.map((p0) => {
    let p = p0.trim();
    const own = subjOf(p);
    const f = fold(p);
    if (own) cur = own;
    else if (cur && (cur.kind === "hole" || cur.kind === "body" || cur.kind === "pocket")) {
      if (PRON.test(f)) p = p.replace(new RegExp(PRON.source, "u"), cur.text);
      else p = `${cur.text} ${p}`;
    }
    // posun díry bez slovesa („Bohrung um 15 mm nach oben“) – sloveso posunu
    const s = subjOf(p);
    if (s?.kind === "hole" && DIR.test(fold(p)) && !MOVE_V.test(fold(p)) && /\d/.test(p)) p = `posunout ${p}`;
    return p;
  });
  return out.join(". ") + (end || ".");
}

/* ───────────── celek ───────────── */

/** úprava textu zadání kola 14 (před ostatními úpravami brief-normalize.ts) */
export function briefK(text: string): string {
  let t = stripIsoFits(text);
  t = threadRetarget(t);
  t = centredPattern(t);
  t = t.replace(PREV, (_m, to: string, from: string) => `z ${from.replace(/\s+/g, "")} na ${to.replace(/\s+/g, "")}`);
  const sents = t.split(/(?<=[.!?])\s+/);
  return sents
    .map((s) => {
      const sp = splitChanges(s);
      const cue = CHG_RE.test(fold(s)) || sp !== s;
      return sp
        .split(/(?<=[.!?])\s+/)
        .map((p) => {
          const tail = /[.!?]\s*$/.exec(p)?.[0] ?? "";
          const core = p.slice(0, p.length - tail.length);
          // čárkou oddělené části jedné změny („Kundenwunsch: Mittelbohrung auf Ø42, sonst unverändert“)
          return core.split(/(?<=,)\s+/).map((q) => diaChange(q, cue)).join(" ") + tail;
        })
        .join(" ");
    })
    .join(" ");
}
