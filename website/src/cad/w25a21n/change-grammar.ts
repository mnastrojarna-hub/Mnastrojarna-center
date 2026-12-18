/**
 * Vlna 25 kolo 16b (A21, stopa a21n – ověření kola 15, kap. 3): OBECNÝ PARSER ZMĚN ZADÁNÍ místo dalších vzorů.
 *
 * Věta změny se rozloží na ČÁSTI (čárka, středník, dvojtečka, „a / and / und / sowie“) a každá část se čte jako
 *   PRVEK (díra / díl) × VLASTNOST (délka, šířka, tloušťka, výška, hloubka, průměr, poloha) × HODNOTA,
 * kde hodnota je jeden z druhů:
 *   - CÍL („na 120“, „to Ø42“, „auf 140“, „bude 45“, „Länge 160“ ve výčtu, „Ø45 → Ø48“, „42 statt 40“),
 *   - ZMĚNA O („o 15 mm“, „by 10 mm“, „um 2 mm“, „+5 mm“, „20 mm länger“, „trim 20 mm off“),
 *   - POMĚR – cíl („na 3/4“, „three quarters as wide“, „na polovinu“, „halve“, „double“, „1.5 times as thick“,
 *     „auf das Doppelte“, „tři čtvrtiny dosavadní“, „drei Fünftel“) nebo změna o („o třetinu“, „a quarter narrower“,
 *     „um ein Viertel“, „by a fifth“, „o polovinu větší“, „o 20 %“, „20 % kleiner“, „+50 %“, „−25 %“, „minus 10 %“),
 *   - POSUN díry („o 10 mm doleva“, „5 mm down“, „nach rechts“) nebo STŘED desky („do středu“, „center the hole“,
 *     „in die Plattenmitte“).
 * Část bez vlastního slovesa / prvku dědí sloveso, směr a prvek předchozí části („Délku na 120, šířku na 70 a díru na Ø14“,
 * „Move the hole 10 mm up and 5 mm to the right“, „Lengthen the plate by 10 mm and the hole diameter by 2 mm“).
 * Třída tolerance (H7) se přiřadí průměru díry téže věty; stará hodnota („místo 40“, „(dříve 45)“, „bisher Ø45“, „rather
 * than 36“) se spotřebuje jako odkaz.
 *
 * Část se SLOVEM ZMĚNY a předmětem, ale BEZ rozpoznané hodnoty („Make the hole bigger“, „etwas dünner“, „trochu zmenšit“)
 * je OTEVŘENÁ – nikdy tiché HOTOVO (w25a21n/change-open.ts → K POTVRZENÍ s citací). Část s číslem, které parser
 * nevysvětlí (závit M10, poloha „na 50; 30“, rozměry „A × B“), parser nepřebírá: celou větu nechá dřívějším vzorům.
 * Čisté funkce bez jádra.
 */

export type Prop = "len" | "width" | "thick" | "height" | "depth" | "dia";
export type Val =
  | { k: "abs"; v: number; was?: number }
  | { k: "rel"; d: number }
  | { k: "mul"; m: number }
  | { k: "move"; by: [number, number] }
  | { k: "center" };
export type Feat = "hole" | "body";
export type Change = { feat: Feat; prop: Prop | "pos"; val: Val; fit?: string; center?: boolean; holeDia?: number };
export type ParsedSentence = {
  /** rozpoznané změny v pořadí zápisu */
  changes: Change[];
  /** věta obsahuje slovo / znak změny */
  cue: boolean;
  /** části se slovem změny a předmětem, ale bez hodnoty (otevřené – K POTVRZENÍ) */
  open: string[];
  /** všechny části věty parser vysvětlil (lze větu přepsat na kanonický tvar) */
  complete: boolean;
};

/** složení textu bez diakritiky se ZACHOVANOU délkou (indexy odpovídají původnímu textu v NFC) */
export function foldKeep(s0: string): string {
  const s = s0.normalize("NFC");
  let out = "";
  for (const ch of s) {
    let c = ch.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    if (c === "ß") c = "s";
    if (c === "ø" || c === "⌀") c = "Ø";
    if (c === "−" || c === "–" || c === "—") c = ch === "−" ? "-" : "–";
    if (c.length !== ch.length) c = c.length > ch.length ? c.slice(0, ch.length) : c.padEnd(ch.length, " ");
    out += c;
  }
  return out;
}

const W = (x: string) => new RegExp(String.raw`(?<![\p{L}])(?:${x})(?![\p{L}])`, "u");
const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const num = (s: string) => Number(s.replace(",", "."));

/* ───────────── slovník (text bez diakritiky, malými písmeny, ß → s) ───────────── */

const PROP_NOUN: [Prop, RegExp][] = [
  ["dia", W(String.raw`prumer\w*|diameter|dia\.?|\w*durchmesser\w*`)],
  ["depth", W(String.raw`hloubk\w*|depth|\w*tiefe`)],
  ["thick", W(String.raw`tloust\w*|thickness|\w*dicke|\w*starke|sil[auy]`)],
  ["height", W(String.raw`vysk\w*|height|\w*hohe`)],
  ["len", W(String.raw`delk\w*|length|\w*lange|\w*langen`)],
  ["width", W(String.raw`sirk\w*|width|\w*breite`)],
];
/** srovnání / přídavné jméno: [vlastnost | null = velikost, směr (0 = bez směru)] */
const ADJ: [Prop | null, number, RegExp][] = [
  ["len", 1, W(String.raw`delsi\w*|longer|langer\w*`)],
  ["len", -1, W(String.raw`kratsi\w*|shorter|kurzer\w*`)],
  ["width", 1, W(String.raw`sirsi\w*|wider|breiter\w*`)],
  ["width", -1, W(String.raw`uzsi\w*|narrower|schmaler\w*`)],
  ["thick", 1, W(String.raw`silnejsi\w*|tlustsi\w*|thicker|dicker\w*|starker\w*`)],
  ["thick", -1, W(String.raw`tensi\w*|tenci\w*|thinner|dunner\w*`)],
  ["height", 1, W(String.raw`vyssi\w*|higher|taller|hoher\w*`)],
  ["height", -1, W(String.raw`nizsi\w*|niedriger\w*`)],
  ["depth", 1, W(String.raw`hlubsi\w*|deeper|tiefer\w*`)],
  ["depth", -1, W(String.raw`melci\w*|shallower|flacher\w*`)],
  [null, 1, W(String.raw`vetsi\w*|bigger|larger|groser\w*|grosser\w*`)],
  [null, -1, W(String.raw`mensi\w*|smaller|kleiner\w*`)],
  ["len", 0, W(String.raw`long|lang|dlouh\w*`)],
  ["width", 0, W(String.raw`wide|breit|sirok\w*`)],
  ["thick", 0, W(String.raw`thick|dick|tlust\w*`)],
  ["height", 0, W(String.raw`high|tall|hoch|vysok\w*`)],
  ["depth", 0, W(String.raw`deep|tief|hlubok\w*`)],
];
/** srovnávací tvary (pro „20 mm länger“) */
const CMP_W = String.raw`delsi\w*|longer|langer\w*|kratsi\w*|shorter|kurzer\w*|sirsi\w*|wider|breiter\w*|uzsi\w*|narrower|schmaler\w*|silnejsi\w*|tlustsi\w*|thicker|dicker\w*|tensi\w*|tenci\w*|thinner|dunner\w*|vyssi\w*|higher|taller|hoher\w*|nizsi\w*|hlubsi\w*|deeper|tiefer\w*|melci\w*|shallower|flacher\w*|vetsi\w*|bigger|larger|groser\w*|mensi\w*|smaller|kleiner\w*`;
/** sloveso s vlastností a směrem */
const VERB_PROP: [Prop | null, number, RegExp, Feat | null][] = [
  ["len", 1, W(String.raw`prodlouz\w*|lengthen\w*|extend\w*|verlanger\w*`), "body"],
  ["len", -1, W(String.raw`zkrat\w*|shorten\w*|verkurz\w*|kurzen|kurze|kurz|trim\w*`), "body"],
  ["width", -1, W(String.raw`zuz\w*|narrow\w*|verschmaler\w*`), "body"],
  ["width", 1, W(String.raw`verbreiter\w*`), "body"],
  ["thick", 1, W(String.raw`zesil\w*|thicken\w*|verstark\w*`), "body"],
  ["thick", -1, W(String.raw`zeslab\w*|zten\w*`), "body"],
  ["depth", 1, W(String.raw`prohloub\w*|deepen\w*|vertief\w*`), null],
  ["dia", 1, W(String.raw`rozvrt\w*|vystruz\w*|prevrt\w*|aufbohr\w*|aufweit\w*|aufreib\w*|ream\w*|bore|bored|boring`), "hole"],
  // „rozšířit / widen / erweitern“: díra = průměr, díl = šířka (rozhodne prvek části)
  [null, 1, W(String.raw`rozsir\w*|widen\w*|erweiter\w*|open\w*`), null],
  [null, 1, W(String.raw`zvets\w*|zvys\w*|navys\w*|increas\w*|enlarg\w*|rais\w*|grow\w*|vergros\w*|erhoh\w*|plus`), null],
  [null, -1, W(String.raw`zmens\w*|sniz\w*|reduc\w*|decreas\w*|lower\w*|verklein\w*|verringer\w*|reduzier\w*|minus|down|less|weniger|cut`), null],
];
/** sloveso nastavení / změny bez směru (cíl) */
const SET = W(String.raw`zmen\w*|men[ií]\w*|meni|change\w*|set|nastav\w*|make|udel\w*|udelat|machen|mach|ander\w*|bude|budou|will|becom\w*|wird|werden|neu\w*|nove|novy|nova|now|jetzt|ted|should|ma\s+byt|soll\w*|dat|put|setzen|uprav\w*|adjust\w*|tweak\w*|chce\w*|chteji|need\w*|want\w*|asks?|brauch\w*|moc|mel[ao]?|muss|must|needs`);
const MOVE_VERB = W(String.raw`posun\w*|presun\w*|move\w*|shift\w*|verschieb\w*|versetz\w*|dat|put|place\w*|setzen`);
const HOLE_W = String.raw`dir[auyeo]?|dirou|otvor\w*|vrt\w*|holes?|bore|bores|\w*bohrung\w*|loch\w*`;
const HOLE = W(HOLE_W);
const BODY = W(String.raw`desk\w*|plech\w*|dil\w*|kvadr\w*|hranol\w*|plate\w*|part|block|bar|platte\w*|teil\w*|bauteil\w*|kotouc\w*|disc|disk|scheibe\w*|talir\w*|prirub\w*|flange|flansch\w*`);
const CENTER_Q = W(String.raw`stred\w*|prostred\w*|uprostred|central\w*|centre|center|middle|mittel\w*|zentral\w*|mitte|mittler\w*|mittig\w*`);
const CENTER_TO = new RegExp(String.raw`(?<![\p{L}])(?:(?:do|na)\s+stred\w*|doprostred\w*|(?:to|into|at|in|on)\s+(?:the\s+)?(?:cent(?:er|re)|middle)|cent(?:er|re)\s+(?:the|it)|in\s+die\s+\w*mitte|\w*mitte\s+(?:verschieb|setz|leg)|mittig|zentrier\w*)(?![\p{L}])`, "u");
const KEEP = W(String.raw`zustava\w*|zustane|zustanou|bleib\w*|unchanged|unverandert|keep\w*|stays|remains?|beze?\s+zmen\w*|plati|platí|zachov\w*|same|gleich|wie\s+bisher|as\s+before|ostatni|rest|zbytek|all\s+else|everything\s+else|alles\s+andere`);
/** úvodní hlavička věty změny („Změny:“, „New dimensions:“, „Neue Maße –“, „Rev. B:“, „Änderung“, „Prosím:“) */
const HEADER = /^\s*(?:(?:rev(?:ize|ision)?\.?\s*[a-z0-9]{0,2}|zmen[ay]|zmena|changes?|update|new\s+dimensions?|nove\s+rozmery|neue\s+mase|anderung(?:en)?|korrektur|oprava|uprava\s+od\s+zakaznika|pokyn\s+zakaznika|delta|prosim|please|bitte)\s*[:–-]?\s*)+/u;
const POLITE = W(String.raw`prosim|please|bitte|kindly|could\s+you|can\s+you|would\s+you|jen|only|nur|etwa|jeweils`);
/** zlomky slovy: jmenovatel */
const DEN: [number, string][] = [
  [2, String.raw`polovin\w*|pulk\w*|half|halfte|halbe?\w*`],
  [3, String.raw`tretin\w*|thirds?|drittel\w*`],
  [4, String.raw`ctvrtin\w*|quarters?|viertel\w*`],
  [5, String.raw`petin\w*|fifths?|funftel\w*`],
  [6, String.raw`sestin\w*|sixths?|sechstel\w*`],
  [8, String.raw`osmin\w*|eighths?|achtel\w*`],
  [10, String.raw`desetin\w*|tenths?|zehntel\w*`],
];
const NUMER: [number, string][] = [
  [1, String.raw`jedn\w*|one|an?|ein\w*`],
  [2, String.raw`dve|dva|two|zwei`],
  [3, String.raw`tri|three|drei`],
  [4, String.raw`ctyri|four|vier`],
];
const MULT: [number, RegExp][] = [
  [2, W(String.raw`zdvojnasob\w*|dvojnasob\w*|doubl\w*|twice|verdoppel\w*|doppelt\w*|doppelte\w*|zweifach\w*|dvakrat`)],
  [3, W(String.raw`ztrojnasob\w*|trojnasob\w*|tripl\w*|thrice|verdreifach\w*|dreifach\w*|trikrat`)],
  [0.5, W(String.raw`halve\w*|halbier\w*|napul|zpolovit\w*`)],
];
/** směry posunu */
const DIRS: [[number, number], RegExp][] = [
  [[1, 0], W(String.raw`doprava|vpravo|right|rechts|nach\s+rechts`)],
  [[-1, 0], W(String.raw`doleva|vlevo|left|links|nach\s+links`)],
  [[0, 1], W(String.raw`nahoru|vzhuru|nahore|up|upward\w*|oben|nach\s+oben`)],
  [[0, -1], W(String.raw`dolu|dole|down|downward\w*|unten|nach\s+unten`)],
];
const PCT = String.raw`(?:%|procent\w*|percent|per\s*cent|prozent\w*)`;
/** předložka cíle / slovo nastavení těsně před hodnotou */
const TO_BEFORE = /(?<![\p{L}])(?:na|to|auf|at|on|=|:|bude(?:\s+nove)?|budou|nove|will\s+be|be|becomes?|is\s+now|now|wird(?:\s+neu)?|neu|jetzt|ted|changes?\s+to|should\s+now\s+be|chce|chteji|wants?)\s*$/u;
/** předložka změny o */
const BY_BEFORE = /(?<![\p{L}])(?:o|by|um)\s*$/u;
/** stará hodnota (odkaz) */
const WAS_BEFORE = /(?<![\p{L}])(?:z|ze|from|von|misto|namisto|instead\s+of|rather\s+than|statt|anstatt|anstelle\s+von|drive|puvodne|predtim|byl[ao]?|was|previously|formerly|originally|bisher|vorher|fruher|ursprunglich|alt)\s*(?:(?:dosavadn\w*|puvodn\w*|current|original|bisherig\w*|the|des|der|von|des\s+bisherigen)\s+){0,2}:?\s*$/u;

/** třída ISO 286 v původním textu části (bez M závitu, A formátu, R poloměru; číslo 1…18) */
const FIT_RE = /(?<![\p{L}\d])((?:JS|js|[B-HJKNPS-Z]|[b-hjknps-z])(?:1[0-8]|[1-9]))(?![\p{L}\d])/u;

type Clause = { f: string; o: string };

/** části věty (čárka / středník / dvojtečka / spojka) – na složeném i původním textu se stejnými indexy */
function clauses(f: string, o: string): Clause[] {
  const english = /(?<![\p{L}])(?:the|by|to|and|of|make|hole|plate|width|length|move)(?![\p{L}])/u.test(f);
  const cuts: [number, number][] = [];
  const re = new RegExp(String.raw`\s*[,;:]\s+(?=[^\d\s])|\s+[–-]\s+|\s+(?:and|und|sowie|as\s+well\s+as|plus)\s+|\s+a\s+(?!(?:quarter|third|fifth|half|bit|little|few|tenth|sixth|eighth)\b)|\s+i\s+(?=\p{L})`, "gu");
  for (const m of f.matchAll(re)) {
    if (english && /^\s+a\s+$/u.test(m[0])) continue;
    if (/^\s+i\s+$/u.test(m[0]) && english) continue;
    cuts.push([m.index!, m.index! + m[0].length]);
  }
  const out: Clause[] = [];
  let at = 0;
  for (const [a, b] of cuts) {
    if (a > at) out.push({ f: f.slice(at, a), o: o.slice(at, a) });
    at = b;
  }
  out.push({ f: f.slice(at), o: o.slice(at) });
  return out.filter((c) => c.f.trim());
}

/** zlomek ve složeném textu: [poměr, index, délka] */
function fractionOf(f: string): [number, number, number] | null {
  const n = /(?<![\d.,/])(\d{1,2})\s*\/\s*(\d{1,2})(?![\d.,/])/u.exec(f);
  if (n && Number(n[2]) >= 2 && Number(n[1]) < 20) return [Number(n[1]) / Number(n[2]), n.index, n[0].length];
  for (const [d, dw] of DEN) {
    const m = new RegExp(String.raw`(?<![\p{L}])(?:(${NUMER.map(([, w]) => w).join("|")})\s+)?(?:${dw})(?![\p{L}])`, "u").exec(f);
    if (!m) continue;
    let k = 1;
    if (m[1]) for (const [v, w] of NUMER) if (new RegExp(String.raw`^(?:${w})$`, "u").test(m[1])) k = v;
    return [k / d, m.index, m[0].length];
  }
  return null;
}

/** vyjme úsek (nahradí mezerami – indexy zůstanou) */
const cut = (s: string, a: number, n: number) => s.slice(0, a) + " ".repeat(n) + s.slice(a + n);

type Inherit = { dir: number; feat: Feat | null; prop: Prop | null; mode: "move" | "size" | null; center: boolean; holeDia?: number };
type ClauseR =
  | { k: "change"; ch: Change[]; inh: Inherit; cue: boolean }
  | { k: "fit"; fit: string }
  | { k: "was"; v: number }
  | { k: "keep" }
  | { k: "none" }
  | { k: "open"; inh: Inherit }
  | { k: "subject"; inh: Inherit }
  | { k: "unknown" };

function parseClause(c: Clause, prev: Inherit, sentenceHole: boolean): ClauseR {
  let f = c.f.replace(POLITE, (m) => " ".repeat(m.length));
  const o = c.o;
  if (!/\p{L}|\d/u.test(f)) return { k: "none" };
  // „ostatní beze změny (talíř Ø120 …)“, „Bohrung bleibt“ – část jen potvrzuje dřívější údaje
  if (KEEP.test(f) && !/(?<![\p{L}])(?:na|to|auf)\s+Ø?\s*\d/u.test(f)) return { k: "keep" };
  // závit, rozměry „A × B“, poloha „x; y“ → parser větu nepřebírá
  if (/(?<![\p{L}])m\s?\d/u.test(f) || /\d\s*[×x*]\s*\d/u.test(f) || /\d\s*;\s*\d/u.test(f)) return { k: "unknown" };
  // třída tolerance
  let fit: string | undefined;
  const fm = FIT_RE.exec(o);
  if (fm) {
    const before = foldKeep(o.slice(0, fm.index));
    // jen za číslem / Ø-číslem, za slovem tolerance / uložení, nebo samotná část
    if (/(?:\d\s*(?:mm)?|tolerance\w*|toleranc\w*|tol\.?|ulozeni\w*|licovani|fit|passung|toleranz\w*|with\s+an?|mit|s|se|:)\s*$/u.test(before) || !before.trim()) {
      fit = fm[1];
      f = cut(f, fm.index, fm[0].length);
      f = f.replace(W(String.raw`(?:s|se|with|mit|in)?\s*(?:an?\s+)?(?:tolerance\w*|toleranc\w*|tol\.|ulozeni\w*|licovani\w*|fit|passung|toleranz\w*)`), (m) => " ".repeat(m.length));
    }
  }
  if (fit && !/\d|\p{L}{3}/u.test(f.replace(/(?<![\p{L}])(?:s|se|with|mit|an?|the|der|die)(?![\p{L}])/gu, ""))) return { k: "fit", fit };
  // stará hodnota (odkaz): „místo dosavadních Ø45“, „(dříve 45)“, „bisher Ø45“, „rather than 36“, „z Ø40“
  let was: number | undefined;
  for (;;) {
    let hit = false;
    for (const m of f.matchAll(new RegExp(String.raw`Ø?\s*${NUM}\s*(?:mm)?`, "gu"))) {
      if (WAS_BEFORE.test(f.slice(0, m.index).replace(/[(]\s*$/u, ""))) {
        // „z Ø40 na Ø42“ – „z“ je odkaz jen s cílem za ním
        const pre = /(?<![\p{L}])(?:z|ze|from|von)\s*$/u.test(f.slice(0, m.index));
        if (pre && !/^\s*(?:mm\s*)?(?:na|to|auf)\s/u.test(f.slice(m.index! + m[0].length))) continue;
        was = num(m[1]);
        const wm = WAS_BEFORE.exec(f.slice(0, m.index))!;
        f = cut(f, wm.index, m.index! - wm.index + m[0].length);
        hit = true;
        break;
      }
    }
    if (!hit) break;
  }
  // šipka „Ø45 → Ø48“: levá strana je stará hodnota
  const ar = new RegExp(String.raw`Ø?\s*${NUM}\s*(?:mm\s*)?(?:→|->|=>|⇒)\s*`, "u").exec(f);
  if (ar) {
    was = num(ar[1]);
    f = cut(f, ar.index, ar[0].length);
  }
  if (was !== undefined && !/\d/.test(f) && !/\p{L}{3}/u.test(f.replace(/(?<![\p{L}])(?:mm|byl[ao]?|was|bisher|statt|instead|of|than|the|der|die|des)(?![\p{L}])/gu, ""))) return { k: "was", v: was };

  // prvek, vlastnost, směr
  const hole = HOLE.test(f);
  const body = BODY.test(f);
  let feat: Feat | null = hole ? "hole" : body ? "body" : null;
  let prop: Prop | null = null;
  let dir = 0;
  let cue = was !== undefined;
  for (const [p, re] of PROP_NOUN) if (re.test(f)) { prop = p; break; }
  let propWord = prop !== null;
  if (prop === "dia" && !hole && /(?<![\p{L}])(?:hole|dir|otvor|bohrung|loch)/u.test(f)) feat = "hole";
  if (prop === "dia" && !feat) feat = prev.feat === "body" && BODY.test(f) ? "body" : "hole";
  for (const [p, d, re] of ADJ) {
    if (!re.test(f)) continue;
    if (d) { dir = d; cue = true; }
    if (!prop) prop = p ?? (feat === "hole" || (!feat && prev.feat === "hole") ? "dia" : null);
    if (prop) propWord = true;
    break;
  }
  let verbFeat: Feat | null = null;
  for (const [p, d, re, vf] of VERB_PROP) {
    if (!re.test(f)) continue;
    cue = true;
    if (!dir) dir = d;
    if (p === "dia" && !feat) feat = "hole";
    if (!prop) {
      if (p && (p !== "dia" || feat !== "body")) prop = p === "dia" && feat !== "hole" ? null : p;
      else if (!p && /rozsir|widen|erweiter|open/u.test(re.source)) prop = feat === "hole" ? "dia" : feat === "body" ? "width" : null;
    }
    verbFeat = vf;
    break;
  }
  if (SET.test(f)) cue = true;
  // „o polovinu větší“, „Šířku o 10 % menší“: srovnání bez slovesa
  const center = CENTER_Q.test(f) || (!feat && prev.center);
  const centerTo = CENTER_TO.test(f);
  const dirs = DIRS.filter(([, re]) => re.test(f));
  const moveVerb = MOVE_VERB.test(f);
  if (moveVerb) cue = true;

  // dědění z předchozí části (sloveso / směr / prvek)
  if (!feat && prev.feat && (prop || dirs.length || /\d/.test(f) || fractionOf(f))) feat = prev.feat;
  if (!dir && prev.dir && !moveVerb) dir = prev.dir;
  if (!prop && !dirs.length && prev.prop && !centerTo && feat === prev.feat && !hole && !body) prop = prev.prop;
  // sloveso délky / šířky bez předmětu: díl, jen když věta jinde jmenuje díru („Shorten by 15 mm and move the hole …“)
  if (!feat && verbFeat === "body" && (body || sentenceHole)) feat = "body";
  if (!feat && prop && prop !== "dia" && body) feat = "body";
  if (!feat && prop && propWord && prop !== "dia" && prop !== "depth") feat = "body";

  const inh: Inherit = { dir, feat, prop, mode: null, center: center && feat === "hole", ...(prev.holeDia !== undefined && feat === "hole" ? { holeDia: prev.holeDia } : {}) };
  // díra jmenovaná průměrem („díru Ø12“, „the Ø12 hole“) – výběr díry, ne hodnota (jen s jinou hodnotou v části)
  const named0 = new RegExp(String.raw`(?:${HOLE_W})\s+Ø\s*${NUM}|Ø\s*${NUM}\s+(?:${HOLE_W})`, "u").exec(f);
  const named = named0 && /\d/.test(cut(f, named0.index, named0[0].length)) || named0 && (centerTo || dirs.length) ? named0 : null;

  // STŘED desky
  if (feat === "hole" && centerTo && (moveVerb || /(?<![\p{L}])(?:cent(?:er|re)|zentrier\w*|doprostred\w*|mittig)/u.test(f))) {
    if (/\d/.test(f.replace(named?.[0] ?? "", ""))) return { k: "unknown" };
    return { k: "change", ch: [{ feat: "hole", prop: "pos", val: { k: "center" }, ...(named ? { holeDia: num(named[1] ?? named[2]) } : {}) }], inh: { ...inh, mode: "move" }, cue: true };
  }
  // POSUN díry
  if ((feat === "hole" || (!feat && prev.mode === "move")) && dirs.length && (moveVerb || prev.mode === "move" || /\d/.test(f))) {
    let g = named ? cut(f, named.index, named[0].length) : f;
    const ns = [...g.matchAll(new RegExp(String.raw`(?:(?:o|by|um)\s+)?${NUM}\s*(?:mm)?`, "gu"))];
    if (dirs.length !== 1 || ns.length !== 1) return ns.length || dirs.length !== 1 ? { k: "unknown" } : { k: "open", inh };
    const d = num(ns[0][1]);
    g = cut(g, ns[0].index!, ns[0][0].length);
    const v = dirs[0][0];
    return { k: "change", ch: [{ feat: "hole", prop: "pos", val: { k: "move", by: [v[0] * d, v[1] * d] }, ...(named ? { holeDia: num(named[1] ?? named[2]) } : prev.holeDia !== undefined ? { holeDia: prev.holeDia } : {}) }], inh: { ...inh, feat: "hole", mode: "move", ...(named ? { holeDia: num(named[1] ?? named[2]) } : {}) }, cue: true };
  }
  // posun na souřadnice („move the hole to 30,25“, „na 50; 30“) čtou dřívější vzory
  if (feat === "hole" && moveVerb && !dirs.length) return { k: "unknown" };
  if (feat === "hole" && !prop) prop = "dia";
  if (feat === "hole" && dirs.length && !/\d/.test(f)) return cue ? { k: "open", inh } : { k: "none" };

  // hodnota: procenta → zlomek → násobek → o N → cíl
  let g = named && (prop === "dia" || feat === "hole") ? cut(f, named.index, named[0].length) : f;
  const holeDia = named ? num(named[1] ?? named[2]) : undefined;
  // otevřená část jen s předmětem (díra, díl, rozměr); bez něj větu čtou dřívější vzory
  const openOr = (): ClauseR => (feat || prop ? { k: "open", inh } : { k: "unknown" });
  const mk = (val: Val, toPrep = false): ClauseR => {
    if (!prop || !feat) return cue || val.k !== "abs" ? openOr() : { k: "unknown" };
    const ch: Change = { feat, prop, val, ...(fit ? { fit } : {}), ...(feat === "hole" && center ? { center: true } : {}), ...(holeDia !== undefined ? { holeDia } : {}) };
    if (val.k === "abs" && was !== undefined) val.was = was;
    return { k: "change", ch: [ch], inh: { ...inh, mode: "size", ...(holeDia !== undefined ? { holeDia } : {}) }, cue: cue || toPrep || val.k !== "abs" };
  };
  const rest = (s: string) => /\d/.test(s);
  // procenta
  const pm = new RegExp(String.raw`(?:(o|by|um|na|to|auf|minus|plus)\s+)?([+-])?\s*${NUM}\s*${PCT}`, "u").exec(g);
  if (pm) {
    g = cut(g, pm.index, pm[0].length);
    if (rest(g)) return { k: "unknown" };
    const p = num(pm[3]) / 100;
    if (pm[1] && /^(?:na|to|auf)$/u.test(pm[1])) return mk({ k: "mul", m: p });
    const sg = pm[2] === "+" || pm[1] === "plus" ? 1 : pm[2] === "-" || pm[1] === "minus" ? -1 : dir;
    if (!sg) return openOr();
    return mk({ k: "mul", m: 1 + sg * p });
  }
  // zlomek
  const fr = fractionOf(g);
  if (fr) {
    const [r, at, n] = fr;
    const before = g.slice(0, at);
    g = cut(g, at, n);
    if (rest(g)) return { k: "unknown" };
    const delta = BY_BEFORE.test(before) || (!/(?<![\p{L}])(?:na|to|auf|down\s+to|of|as|so|bude|be|will|wird)\s*$/u.test(before) && ADJ.some(([, d, re]) => d !== 0 && re.test(g)) && !/(?<![\p{L}])(?:as|so|wie|jako)(?![\p{L}])/u.test(g));
    if (delta) {
      if (!dir) return openOr();
      return mk({ k: "mul", m: 1 + dir * r });
    }
    return mk({ k: "mul", m: r });
  }
  // násobek
  const tm = new RegExp(String.raw`${NUM}\s*(?:-?\s*(?:times|krat|nasob\w*|fach\w*|mal)|x(?=\s+(?:as|so|tak)))`, "u").exec(g);
  if (tm) {
    g = cut(g, tm.index, tm[0].length);
    if (rest(g)) return { k: "unknown" };
    return mk({ k: "mul", m: num(tm[1]) });
  }
  for (const [k, re] of MULT) {
    const m = re.exec(g);
    if (!m) continue;
    g = cut(g, m.index, m[0].length);
    if (rest(g)) return { k: "unknown" };
    cue = true;
    return mk({ k: "mul", m: k });
  }
  // o N mm / +N / N mm länger / trim N mm off
  const bm = new RegExp(String.raw`(?<![\d.,])${NUM}\s*(?:mm\s+)?(?=(?:off|${CMP_W})(?![\p{L}]))`, "u").exec(g) ?? new RegExp(String.raw`(?:(?<![\p{L}])(?:o|by|um)\s+|([+-])\s*)Ø?\s*${NUM}\s*(?:mm)?(?![\d.,])`, "u").exec(g);
  // cíl
  const targets = [...g.matchAll(new RegExp(String.raw`(Ø)?\s*${NUM}\s*(?:mm)?(?![\d.,])`, "gu"))];
  const tgt = targets.find((m) => TO_BEFORE.test(g.slice(0, m.index)) || !!m[1]);
  if (bm && (!tgt || tgt.index === bm.index || /^\d/.test(bm[0]))) {
    const isSign = bm[0].trim().startsWith("+") || bm[0].trim().startsWith("-");
    const val = isSign ? num(bm[2] ?? bm[1]) : num(bm[1] ?? bm[2]);
    g = cut(g, bm.index, bm[0].length);
    if (rest(g)) return { k: "unknown" };
    const sg = isSign ? (bm[0].trim().startsWith("+") ? 1 : -1) : /(?<![\p{L}])off(?![\p{L}])/u.test(g) ? -1 : dir;
    if (!sg) return openOr();
    return mk({ k: "rel", d: sg * val });
  }
  if (tgt || (targets.length === 1 && (prop || feat === "hole"))) {
    const t = tgt ?? targets[0];
    g = cut(g, t.index!, t[0].length);
    // „o 3 mm na Ø48“: změna o i cíl – platí cíl
    if (bm) g = g.replace(new RegExp(String.raw`(?<![\p{L}])(?:o|by|um)\s+${NUM}\s*(?:mm)?`, "u"), (m) => " ".repeat(m.length));
    if (rest(g)) return { k: "unknown" };
    if (!tgt && !cue && !prop) return { k: "unknown" };
    return mk({ k: "abs", v: num(t[2]) }, !!tgt && !t[1]);
  }
  if (rest(g)) return { k: "unknown" };
  if (KEEP.test(f)) return { k: "keep" };
  // slovo změny a předmět bez hodnoty → otevřené
  if ((dir || (cue && !SET.test(f)) || moveVerb || VERB_PROP.some(([, , re]) => re.test(f))) && (feat || prop)) return { k: "open", inh };
  if (cue && (feat || prop) && ADJ.some(([, , re]) => re.test(f))) return { k: "open", inh };
  // předmět bez hodnoty („Zákazník mění střední díru: místo 40 chce 42“) – nese prvek pro další část
  if (feat) return { k: "subject", inh };
  return { k: "none" };
}

/** věta o materiálu, výkresu, termínu nebo počtu kusů – rozměrovou změnou není */
const NOT_DIM = W(String.raw`material\w*|werkstoff\w*|ocel\w*|steel|stahl|nerez\w*|hlinik\w*|alumin\w*|vykres\w*|drawing\w*|zeichnung\w*|termin\w*|deadline|liefer\w*|dodani|kus\w*|ks|pcs|pieces?|stuck\w*|stk|cena|price|preis|revizi|revision\s+of\s+the\s+drawing`);

/** věta, kterou je třeba číst jako změnu: slovo / znak změny, hlavička nebo výčet „vlastnost hodnota“ */
const CUE_ANY = /(?:→|->|=>|%|(?<![\p{L}])(?:procent\w*|percent|prozent\w*|misto|namisto|instead|rather|statt|anstatt|drive|puvodne|bisher|vorher|was|previously)(?![\p{L}]))/u;

/** rozbor jedné věty zadání; null = věta změnou není (popis dílu) */
export function parseSentence(raw: string): ParsedSentence | null {
  const o0 = raw.normalize("NFC");
  const f0 = foldKeep(o0);
  if (/\d\s*[×x*]\s*\d/u.test(f0)) return null; // rozměry „A × B“ – popis dílu
  if (NOT_DIM.test(f0)) return null; // materiál, výkres, termín, počet kusů – čtou jiné kontroly
  const hm = HEADER.exec(f0);
  const header = !!hm && hm[0].trim().length > 0 && /[:–-]|anderung|prosim|please|bitte/u.test(hm[0]);
  const start = hm ? hm[0].length : 0;
  const f = f0.slice(start).replace(/[.!?]\s*$/u, (m) => " ".repeat(m.length)).replace(/[()]/gu, " ");
  const o = o0.slice(start);
  const cs = clauses(f, o);
  const sentenceHole = HOLE.test(f);
  let prev: Inherit = { dir: 0, feat: null, prop: null, mode: null, center: false };
  const changes: Change[] = [];
  const open: string[] = [];
  let complete = true;
  let cue = header || CUE_ANY.test(f);
  let pendingOpen: { text: string; inh: Inherit } | null = null;
  const rs: ClauseR[] = [];
  for (const c of cs) {
    const r = parseClause(c, prev, sentenceHole);
    rs.push(r);
    if (r.k === "change") {
      changes.push(...r.ch);
      prev = r.inh;
      pendingOpen = null;
      cue = cue || r.cue;
    } else if (r.k === "fit") {
      const last = [...changes].reverse().find((x) => x.feat === "hole" && x.prop === "dia");
      if (last) last.fit = r.fit;
      else complete = false;
    } else if (r.k === "was") {
      const last = changes[changes.length - 1];
      if (last && last.val.k === "abs") last.val.was = r.v;
      else complete = false;
      cue = true;
    } else if (r.k === "open") {
      if (pendingOpen) open.push(pendingOpen.text);
      pendingOpen = { text: c.o.trim(), inh: r.inh };
      prev = { ...r.inh };
      cue = true;
    } else if (r.k === "subject") {
      prev = { ...r.inh };
      pendingOpen = SET.test(c.f) ? { text: c.o.trim(), inh: r.inh } : pendingOpen;
    } else if (r.k === "unknown") complete = false;
    else if (r.k === "keep") cue = true;
  }
  if (pendingOpen) open.push(pendingOpen.text);
  // výčet bez slova změny („Length 120, width 70, hole Ø14.“): jen samé části „vlastnost hodnota“, aspoň dvě
  if (!cue) {
    const enumOk = changes.length >= 2 && changes.every((x) => x.val.k === "abs") && rs.every((r) => r.k === "change" || r.k === "keep") && cs.every((c) => /^\s*(?:(?:the|die|der|das)\s+)?\p{L}+\s*:?\s*Ø?\s*\d+(?:[.,]\d+)?\s*(?:mm)?\s*$/u.test(c.f));
    if (!enumOk) return null;
  }
  if (!changes.length && !open.length) return null;
  return { changes, cue: true, open, complete };
}
