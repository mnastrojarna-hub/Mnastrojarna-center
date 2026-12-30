/**
 * Obraty zadání, které polohu nebo délku říkají slovem (vlna 28, AG28-02) → rozměry, které čte čtečka i kontrola A21:
 *
 *  - „hřídel Ø40 × 200, na obou koncích osazení Ø30 délka 40“ → úseky Ø30 × 40, Ø40 × 120, Ø30 × 40,
 *  - „deska 250 × 60 × 8, tři díry Ø10 v ose na x = 25, 125, 225“ → polohy (25; 30), (125; 30), (225; 30),
 *  - „úhelník 80 × 50, šířka 60, v delším rameni dvě díry Ø9, 15 mm od konce a 12 mm od bočních hran“ → polohy v rovině ramene.
 *
 * Zásada R23: přepíše se jen úsek, kterému funkce rozumí celému. Zbylé číslo, chybějící kóta nebo dvojí výklad = text zůstane,
 * jak je, a čtečka se zeptá. `notes` = výklady, které zadání neříká výslovně.
 */
import { tr } from "../i18n";

const N = String.raw`\d+(?:[.,]\d+)?`;
const num = (s: string) => Number(s.replace(",", "."));
const f = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");
const eq = (a: number, b: number) => Math.abs(a - b) < 0.001;
/** stejně dlouhý text malými písmeny bez diakritiky (indexy sedí s originálem) */
const flat = (t: string) => [...t].map((c) => (c.length > 1 ? c : (c.normalize("NFD")[0] ?? c).toLowerCase())).join("").replace(/[ø⌀]/g, "Ø");
const nums = (t: string) => [...t.matchAll(new RegExp(N, "g"))].map((m) => num(m[0]));
export type GeomText = { text: string; notes: string[] };
type Cut = { from: number; to: number; text: string };
const apply = (t: string, cuts: Cut[]) => [...cuts].sort((a, b) => b.from - a.from).reduce((s, c) => s.slice(0, c.from) + c.text + s.slice(c.to), t);

/* ───────────── osazení hřídele ───────────── */

const SHAFT = /\b(?:hridel\w*|shaft|spindle|\w*welle|spindel|cep(?!y|em|u)\w*|pin|bolzen)\b/u;
const LEN = String.raw`(?:\s*[×x*]\s*|\s*,?\s*(?:(?:v|o|in|with|mit|na|auf|over|for|uber)\s+)?(?:(?:a|einer|eine|celkov\w*|overall|total)\s+)?(?:delk\w*|delc\w*|dlouh\w*|dl\.|length|lange|for|over|auf|uber|long)\s*(?:of\s+|von\s+|je\s+|=\s*)?)`;
/** „Ø30 h6 × 40“, „Ø30 délka 40“, „Ø30, 40 mm long“ */
const EL = new RegExp(String.raw`(?:Ø|(?:prumer\w*|diameter|durchmesser)\s+)\s*(${N})\s*(?:mm\s*)?((?:[a-hjkmnprs]|js)\d{1,2}(?![\d.,]))?(?:\s*(?:abgesetzt|abgedreht|osazen\w*|turned\s+down))?(?:${LEN}(${N})|\s*,?\s*(${N})\s*(?:mm\s*)?(?:long|lang)\b)(?:\s*mm\b)?`, "gu");
const STEP = /\b(?:osazen\w*|step(?:s|ped)?|shoulder\w*|turned\s+down|reduced|absatz\w*|abgesetzt\w*|abgedreht\w*)\b/u;
const END = String.raw`(?:konec|konc\w*|ends?|enden?|stran\w*|sides?|seiten?)`;
const BOTH = new RegExp(String.raw`\b(?:(?:obou|oba|kazd\w*|both|each|either|beide\w*)\s+${END}|jede[smr]?\s+(?:ende|seite)|konce\s+(?:jsou\s+)?osazen\w*|ends\s+(?:are\s+)?(?:stepped|turned|reduced)|enden\s+(?:sind\s+)?abge\w*|oboustrann\w*|beidseit\w*)\b`, "u");
const LEFT = new RegExp(String.raw`\b(?:(?:lev\w*|left|linke\w*)(?:-hand)?\s+${END}|vlevo|links)\b`, "u");
const RIGHT = new RegExp(String.raw`\b(?:(?:prav\w*|right|rechte\w*)(?:-hand)?\s+${END}|vpravo|rechts)\b`, "u");
const ONE = new RegExp(String.raw`\b(?:na|jed\w+|one|an|at|on)\s+(?:the\s+|einem\s+)?${END}\b`, "u");
const NOT_TOTAL = /\b(?:mezi\s+osaz\w*|between|zwischen|bez\s+osaz\w*|without|ohne|plus|navic|telo|body|korper|stredni\s+cast|middle)\b/u;
const TOTAL = /\b(?:celkov\w*|total|overall|gesamt\w*)\b/u;
const HOLE = /\b(?:dir\w*|der|otvor\w*|vrt\w*|holes?|bores?|\w*bohrung\w*|loch|kapsa|pocket)\b/u;

/** hranice úseku věty [začátek, konec, začátek i se spojkou]: tečka, středník, čárka mimo číslo, spojka před další stranou */
function clauseAt(ft: string, at: number, end: number): [number, number, number] {
  const cut = new RegExp(String.raw`[.;](?=\s|$)|,(?!\d)|\s(?:a|and|und)\s(?=(?:na\s+|on\s+|at\s+|an\s+|am\s+|v)?(?:the\s+|dem\s+)?(?:lev|prav|left|right|link|recht|jed|one\b))`, "gu");
  let from = 0;
  let cutFrom = 0;
  let to = ft.length;
  for (const m of ft.matchAll(cut)) {
    if (m.index < at) {
      from = m.index + m[0].length;
      cutFrom = /[.;]/.test(m[0]) ? from : m.index;
    }
    else if (m.index >= end) {
      to = m.index;
      break;
    }
  }
  return [from, to, cutFrom];
}

const COLLAR = /\b(?:osazeni\w*|nakruz\w*|collar|shoulder|bund|absatz)\b/u;
const MIDDLE = /\b(?:uprostred|ve\s+stredu|in\s+the\s+(?:middle|cent(?:er|re))|in\s+der\s+mitte|mittig\w*)\b/u;
type El = { at: number; end: number; d: number; l: number; fit?: string };
/** „hřídel Ø40 × 160, uprostřed osazení Ø50 × 20“ → Ø40 × 70, Ø50 × 20, Ø40 × 70 */
function middleCollar(t: string, ft: string, body: El, e: El): (GeomText & { open: boolean }) | null {
  const [from, to, cut] = clauseAt(ft, e.at, e.end);
  const s = ft.slice(from, to);
  const side = (body.l - e.l) / 2;
  if (from <= body.at || !COLLAR.test(s) || !MIDDLE.test(s) || HOLE.test(s) || e.d <= body.d || side <= 0 || body.fit || e.fit || nums(ft.slice(from, e.at)).length || nums(ft.slice(e.end, to)).length) return null;
  const segs = `Ø${f(body.d)} × ${f(side)}, Ø${f(e.d)} × ${f(e.l)}, Ø${f(body.d)} × ${f(side)}`;
  return { text: apply(t, [{ from: body.at, to: body.end, text: segs }, { from: cut, to, text: "" }]), notes: TOTAL.test(ft) ? [] : [tr("délka {0} je celková délka hřídele i s osazením", f(body.l))], open: false };
}

/** celková délka řečená zvlášť („Ø55, celková délka 300“, „350 long overall“) → „Ø55 × 300“; platí pro jediný Ø bez délky a bez strany */
const TOT = new RegExp(String.raw`,?\s*(?:(?:o\s+|v\s+|with\s+(?:an?\s+)?|mit\s+)?(?:celkov\w*\s+del[kc]\w*|delk\w*\s+celkem|(?:total|overall)\s+length|gesamtlange)\s*(?:je\s+|of\s+|von\s+|:\s*|=\s*)?(${N})(?:\s*mm\b)?|(${N})\s*(?:mm\s+)?(?:long\s+overall|(?:total|overall)\s+length|overall|gesamtlange)|(${N})\s*(?:mm\s+)?(?:long|lang)(?=\s*,\s*(?:Ø|diameter|durchmesser)))`, "u");
function withTotal(t: string): string | null {
  const ft = flat(t);
  const m = TOT.exec(ft);
  if (!m || !SHAFT.test(ft)) return null;
  const sided = new RegExp(String.raw`\b(?:lev\w*|left|link\w*|prav\w*|right|recht\w*|obou|oba|both|each|beide\w*|kazd\w*|jed\w+|one|einem|vlevo|vpravo)\s+${END}`, "u");
  const withLen = [...ft.matchAll(EL)].map((x) => x.index);
  const free = [...ft.matchAll(new RegExp(String.raw`(?:(?:telo|nejvetsi|hlavni|main|largest|max\w*|gro(?:ss|ß)te\w*)\s+)?(?:Ø|(?:prumer\w*|diameter|durchmesser)\s+)\s*(${N})(?:\s*mm\b)?(?:\s+(?:main\s+)?diameter)?`, "gu"))]
    .filter((x) => !withLen.some((w) => w >= x.index && w < x.index + x[0].length) && !sided.test(ft.slice(...clauseAt(ft, x.index, x.index + x[0].length).slice(0, 2) as [number, number])));
  if (free.length !== 1) return null;
  const b = free[0];
  return apply(t, [{ from: b.index, to: b.index + b[0].length, text: `Ø${b[1]} × ${m[1] ?? m[2] ?? m[3]}` }, { from: m.index, to: m.index + m[0].length, text: "" }]).replace(/^([^,]*?),\s*(?=,)/u, "$1");
}

/** osazené hřídele; `open` = Ø × délka u konce hřídele, které se do úseků převést nepodařilo */
export function shaftEnds(t: string): GeomText & { open: boolean } {
  const whole = withTotal(t);
  if (whole !== null) {
    const r = endsOf(whole, true);
    if (r.text !== whole) return r;
  }
  return endsOf(t, false);
}
function endsOf(t: string, isTotal: boolean): GeomText & { open: boolean } {
  const ft = flat(t);
  const same = { text: t, notes: [], open: false };
  if (!SHAFT.test(ft)) return same;
  const els = [...ft.matchAll(EL)].map((m) => ({ at: m.index, end: m.index + m[0].length, d: num(m[1]), fit: t.slice(m.index, m.index + m[0].length).match(/\d\s*(?:mm\s*)?((?:[a-zA-Z]|js)\d{1,2})(?![\d.,])/u)?.[1], l: num(m[3] ?? m[4]) }));
  if (els.length < 2) return same;
  const [body, ...rest] = els;
  const collar = rest.length === 1 ? middleCollar(t, ft, body, rest[0]) : null;
  if (collar) return collar;
  const cls = rest.map((e) => ({ e, c: clauseAt(ft, e.at, e.end) }));
  const stated = (c: [number, number, number]) => { const s = ft.slice(c[0], c[1]); return BOTH.test(s) ? "both" : LEFT.test(s) ? "left" : RIGHT.test(s) ? "right" : ONE.test(s) ? "one" : null; };
  const sides = cls.map((x) => stated(x.c));
  if (sides.every((s) => s === null)) return { ...same, open: els.length < 3 && (COLLAR.test(ft) || MIDDLE.test(ft)) };
  const bc = clauseAt(ft, body.at, body.end);
  // výčet úseků zleva doprava smí stranu říct jen u prvního (levý) a posledního (pravý) úseku; jinak by se pořadí spletlo
  const order = [stated(bc), ...sides];
  const listed = els.length > 2 && order.every((x, i) => x === null || (x === "left" && i === 0) || (x === "right" && i === els.length - 1));
  const open = { ...same, open: !listed };
  const [b0, b1] = bc;
  if (sides.includes(null) || (stated(bc) !== null && cls.every((x) => x.c[0] !== b0)) || (!isTotal && NOT_TOTAL.test(ft))) return open;
  const total = isTotal || TOTAL.test(ft.slice(b0, b1));
  // „Ø40 × 200 s čepy Ø30 × 40 na koncích“ může být i 200 + 2 × 40
  if (!total && (!STEP.test(ft) || cls.some((x) => /\b(?:cep\w*|journals?|zapfen)\b/u.test(ft.slice(Math.max(x.c[0], body.end), x.c[1]))))) return open;
  if (cls.some((x) => HOLE.test(ft.slice(x.c[0], x.c[1])) || x.e.d >= body.d)) return open;
  const L = sides.includes("both") ? (rest.length === 1 ? rest[0] : null) : rest[sides.indexOf("left")];
  const R = sides.includes("both") ? L : (rest[sides.indexOf("right")] ?? rest[sides.indexOf("one")]);
  if (L === null || (!sides.includes("both") && rest.length !== Number(!!L) + Number(!!R))) return open;
  const mid = body.l - (L?.l ?? 0) - (R?.l ?? 0);
  if (mid <= 0) return open;
  const segs = [...(L ? [L] : []), { d: body.d, l: mid }, ...(R ? [R] : [])];
  const fits = [...new Set([body, ...rest].filter((e) => e.fit).map((e) => `, Ø${f(e.d)} ${e.fit}`))].join("");
  const cuts: Cut[] = [{ from: body.at, to: body.end, text: `${segs.map((s) => `Ø${f(s.d)} × ${f(s.l)}`).join(", ")}${fits}` }];
  for (const { e, c } of cls) {
    // z úseku zůstane jen to, co s osazením nesouvisí (stejná čárka jako tělo hřídele → jen samotné osazení)
    const from = c[0] <= body.at ? body.end : c[0];
    const other = nums(ft.slice(from, e.at)).length + nums(ft.slice(e.end, c[1])).length;
    if (other) return open;
    cuts.push({ from: from === c[0] ? c[2] : from, to: c[1], text: "" });
  }
  const notes = total ? [] : [tr("délka {0} je celková délka hřídele i s osazením", f(body.l))];
  if (sides.includes("one")) notes.push(tr("osazení je na pravém konci (zadání konec neuvádí)"));
  return { text: apply(t, cuts).replace(/,\s*(?=[,.;]|$)|\.(?=\.(?:\s|$))/gu, ""), notes, open: false };
}

/* ───────────── polohy v ose desky ───────────── */

const LIST = String.raw`(${N}(?:\s*(?:mm\s*)?(?:,(?!\d)|;|/|\s(?:a|and|und)\s)\s*(?:x\s*=\s*)?${N})*)\s*(?:mm\b)?`;
const AXIS = String.raw`(?:(?:v|na|po|podel|on|along|auf|in|entlang)\s+(?:the\s+|der\s+)?(?:(?:podeln\w*|hlavni|stredov\w*|stredni|long(?:itudinal)?|horizontal)\s+)?(?:os[eay]\b|center\s?line|centre\s?line|axis|mittellinie|mittelachse|langsachse|langsmittellinie)(?:\s+(?:desky|dilu|of\s+the\s+plate|der\s+platte))?)`;
const PLATE = new RegExp(String.raw`(?<![Ø\d.,])(?<!Ø\s+)(${N})\s*(?:mm\s*)?[×x*]\s*(${N})\s*(?:mm\s*)?[×x*]\s*(${N})`, "u");
const LEFT_EDGE = String.raw`(?:od|from|vom|von)\s+(?:the\s+|der\s+)?(?:lev\w*|left|linken)\s+(?:hran\w*|okraj\w*|kraj\w*|stran\w*|cel\w*|konc\w*|edge|end|side|rand|kante|seite)`;
const DIR = /\b(?:pricn\w*|transverse|cross|quer\w*)\b|\b(?:ose|osa|axis|achse)\s+[xyz]\b/u;

export function axisPositions(t: string): GeomText {
  const ft = flat(t);
  const same = { text: t, notes: [] };
  const pl = PLATE.exec(ft);
  if (!pl || SHAFT.test(ft) || DIR.test(ft)) return same;
  const [L, W] = [num(pl[1]), num(pl[2])];
  const list = (s: string) => nums(s.replace(/x\s*=/g, " ").replace(/,(?!\d)/g, ";"));
  const write = (m: RegExpExecArray, xs: number[], y: number): GeomText =>
    xs.every((x) => x > 0 && x < L) && y > 0 && y < W ? { text: `${t.slice(0, m.index).replace(/[\s,]+$/u, "")} v ${xs.map((x) => `(${f(x)}; ${f(y)})`).join(", ")}${t.slice(m.index + m[0].length)}`, notes: [] } : same;
  // „na x = 25, 125, 225 a y = 30“
  const xy = new RegExp(String.raw`(?:(?:na|v|at|bei|positions?|polohy)\s+)?(?<![\p{L}\d])x\s*=\s*${LIST}\s*(?:,|a|and|und|,\s*(?:a|and|und))?\s*(?:(?:vsechny|all|alle)\s+)?(?:(?:na|v|at|bei)\s+)?y\s*=\s*(${N})(?![\d.,]*\d|\s*(?:,|a|and|und)\s*\d)(?:\s*mm\b)?`, "u").exec(ft);
  if (xy) return write(xy, list(xy[1]), num(xy[2]));
  const J = String.raw`\s*,?\s*(?:a\s+|and\s+|und\s+)?`;
  const PRE = String.raw`(?:(?:(?:na|v|ve|at|bei|in|mit|with)\s+)?(?:(?:pozicich|polohach|vzdalenost\w*|vzdalen\w*|positions?|positionen|distances?)\s+)?)`;
  const X = String.raw`(?:x\s*=\s*${LIST}(?:\s*${LEFT_EDGE})?|${LIST}\s*${LEFT_EDGE})`;
  const one = new RegExp(String.raw`${AXIS}${J}${PRE}${X}`, "u").exec(ft) ?? new RegExp(String.raw`${PRE}${X}${J}${AXIS}`, "u").exec(ft);
  if (one) return write(one, list(one[1] ?? one[2]), W / 2);
  // „v podélné ose 4 díry Ø11 na x = 30, 110“ – mezi osou a výčtem je jen skupina děr
  const GROUP = String.raw`[\s,:]*(?:(?:jsou|are|sind|liegen|there\s+are)\s+)?(?:(?:\d+\s*[×x*]?|\p{L}+)\s+)?(?:pruchoz\w*\s+|through\s+)?(?:(?:dir\w*|der|otvor\w*|holes?|\w*bohrung\w*|zavit\w*|gewinde|threads?)\s+)?(?:Ø\s*|m)${N}(?:\s*mm\b)?(?:\s+(?:holes?|skrz|through|durch\w*))*`;
  const far = new RegExp(String.raw`(${AXIS})(${GROUP})\s*,?\s*${PRE}${X}`, "u").exec(ft);
  if (far) {
    const g = far.index + far[1].length;
    const w = write(far, list(far[3] ?? far[4]), W / 2);
    return w === same ? same : { text: `${t.slice(0, far.index)}${t.slice(g, g + far[2].length).trim()}${w.text.slice(t.slice(0, far.index).replace(/[\s,]+$/u, "").length)}`, notes: [] };
  }
  // „dvě díry Ø16 na podélné ose, každá 40 mm od kraje“
  const each = new RegExp(String.raw`${AXIS}${J}(?:(?:kazd\w*|each|jeweils|je)\s+(?:je\s+)?(?=[^,.;]*?(?:od|from|vom))|(?=${N}\s*(?:mm\s*)?(?:od|from|von)\s+(?:obou|both|beiden)\s))(${N})\s*(?:mm\s*)?(?:od|from|vom|von)\s+(?:the\s+|an\s+|its\s+|obou\s+|both\s+|beiden\s+)?(?:(?:krajni\w*|kratsi\w*|short)\s+)?(?:kraj\w*|okraj\w*|konc\w*|ends?|edges?|rand|enden?)`, "u").exec(ft);
  const two = each && [...ft.slice(0, each.index).matchAll(COUNT)].at(-1);
  if (each && two && count(two) === 2) return write(each, [num(each[1]), L - num(each[1])], W / 2);
  // „4 díry Ø9 v podélné ose, první 30 mm od levého okraje, rozteč 60“
  const P = String.raw`(?:s\s+|with\s+(?:a\s+)?|mit\s+)?(?:(?:roztec\w*|pitch|spacing|spaced|abstand|teilung)\s*(?:po\s+|of\s+|von\s+)?|at\s+(?=${N}\s*(?:mm\s*)?(?:pitch|spacing|centres|centers)))(${N})(?:\s*mm\b)?(?:\s+(?:apart|pitch|spacing|centres|centers))?`;
  const row = new RegExp(String.raw`${AXIS}${J}(?:(?:the\s+|die\s+)?(?:prvni|first|erste|starting|zacinaj\w*|beginnend)\s+(?:(?:dira|hole|one|bohrung)\s+)?(?:je\s+|is\s+)?(${N})\s*(?:mm\s*)?${LEFT_EDGE}${J}(?:dalsi\s+|then\s+|dann\s+)?${P}|${P}${J}(?:the\s+|die\s+)?(?:prvni|first|erste|starting|zacinaj\w*|beginnend)\s+(?:(?:dira|hole|one|bohrung)\s+)?(?:je\s+|is\s+)?(${N})\s*(?:mm\s*)?${LEFT_EDGE})`, "u").exec(ft);
  const n = row && [...ft.slice(0, row.index).matchAll(COUNT)].at(-1);
  if (row && n) {
    const [x0, p] = row[1] ? [num(row[1]), num(row[2])] : [num(row[4]), num(row[3])];
    return write(row, Array.from({ length: count(n) }, (_, i) => x0 + i * p), W / 2);
  }
  return same;
}

const WORDS: Record<string, number> = { jedna: 1, jednu: 1, one: 1, a: 1, an: 1, eine: 1, dve: 2, dva: 2, two: 2, zwei: 2, tri: 3, three: 3, drei: 3, ctyri: 4, four: 4, vier: 4, pet: 5, five: 5, funf: 5, sest: 6, six: 6, sechs: 6 };
const COUNT = new RegExp(String.raw`(?<![\p{L}\d.,])(?:(\d+)\s*[×x*]?|(${Object.keys(WORDS).join("|")}))\s+(?:(?:through|pruchoz\w*|clearance|plain)\s+)?(?=(?:dir|der|otvor|holes?|\w*bohrung|locher|zavit|Ø)|${N}\s*mm\s+holes?)|(?<![\p{L}\d.,])(\d+)\s*[×x*]\s*(?=[Øm]\s*\d|dir|otvor|hole|bohr)`, "gu");
const count = (m: RegExpMatchArray) => (m[1] ?? m[3] ? Number(m[1] ?? m[3]) : WORDS[m[2]]);

/* ───────────── díry v rameni úhelníku ───────────── */

const LEGW = String.raw`(?:ramen\w*|legs?|\w*schenkel\w*)`;
const LEG = new RegExp(String.raw`(?:(?:v|na|do|in|on|im|am|an)\s+)?(?:the\s+|dem\s+|den\s+|der\s+)?(?:(delsi\w*|longer|long|lang\w*)|(kratsi\w*|shorter|short|kurz\w*)|(svisl\w*|vertical|upright|senkrecht\w*|vertikal\w*)|(vodorovn\w*|horizontal|waagerecht\w*|waagrecht\w*)|(kazd\w*|each|jede[smrn]?(?=\s+\w*schenkel))|(${N})\s*(?:mm\s*|er[\s-]*|-?\s*mm\s*)?)\s*${LEGW}|(?:v|na|in|on|im|am)\s+(?:the\s+)?${LEGW}\s+(?:delky\s+|of\s+|mit\s+)?(${N})(?:\s*mm\b)?(?!\s*(?:mm\s*)?(?:od|from|vom|[×x*;]))`, "gu");
const SHEET = /\b(?:uhelnik\w*|angle|bracket|\w*winkel)\b/u;
const VAL = String.raw`(${N}(?:\s*(?:mm\s*)?(?:a|and|und)\s+${N})?)\s*(?:mm\s*)?`;
const FROM = String.raw`(?:od|from|vom|von)\s+(?:the\s+|der\s+|den\s+|dem\s+|jeho\s+|its\s+)?`;
const LEGS_OF = String.raw`(?:\s+(?:tohoto\s+|daneho\s+)?(?:ramen\w*|of\s+(?:the|that|each)\s+leg|des\s+schenkels))?`;
const R_END = new RegExp(String.raw`${VAL}${FROM}(?:(?:voln\w*|free|freien|horni\w*|vnejsi\w*|outer)\s+)?(?:konc\w*|end|ende|leg\s+end|schenkelende|voln\w*\s+(?:hran\w*|okraj\w*)|okraj\w*(?=\s+ramen)|free\s+edge|freien\s+kante)${LEGS_OF}`, "u");
/** „od horní hrany 15“ – pořadí obráceně */
const R_END2 = new RegExp(String.raw`(?:vzdalenost\w*\s+)?${FROM}(?:voln\w*\s+)?(?:konc\w*|end|ende|schenkelende)${LEGS_OF}\s+(${N})(?:\s*mm\b)?`, "u");
const R_TOP = new RegExp(String.raw`${VAL}${FROM}(?:horni\w*\s+(?:hran\w*|okraj\w*)|top\s+edge|upper\s+edge|ober(?:en|er)?\s*kante)|(?:vzdalenost\w*\s+)?${FROM}(?:horni\w*\s+(?:hran\w*|okraj\w*)|top\s+edge|upper\s+edge|ober(?:en|er)?\s*kante)\s+(${N})(?:\s*mm\b)?`, "u");
const R_SIDE2 = new RegExp(String.raw`(?:vzdalenost\w*\s+)?${FROM}(?:bocni\w*\s+(?:hran\w*|okraj\w*|stran\w*)|bok\w*|sides?(?:\s+edges?)?|seiten\w*)\s+(${N})(?:\s*mm\b)?`, "u");
const R_CORNER = new RegExp(String.raw`${VAL}${FROM}(?:(?:vnejsi\w*|outside|outer|ausseren|aussen)\s+(?:roh\w*|hran\w*\s+ohybu|corner|edge\s+of\s+the\s+bend|ecke|biegekante)|aussenecke|aussenkante\s+der\s+biegung)`, "u");
const R_SIDE = new RegExp(String.raw`${VAL}${FROM}(?:bocni\w*\s+(?:hran\w*|okraj\w*|stran\w*)|bok\w*|(?:both\s+|the\s+|each\s+|obou\s+)?sides?(?:\s+edges?)?|long\s+edges?|seitenkante\w*|seitlichen\s+kanten|seitenrand\w*|seiten|(?:o?kraj\w*|hran\w*)\s+sirky)`, "u");
const R_PITCH = new RegExp(String.raw`(?:s\s+|with\s+(?:a\s+)?|mit\s+(?:einem\s+)?)?(?:roztec\w*|pitch|spacing|spaced|(?:loch)?abstand)\s*(?:of\s+|von\s+)?(${N})(?:\s*mm\b)?(?:\s+apart)?|(${N})\s*(?:mm\s+)?apart\b`, "u");
const R_ALL = new RegExp(String.raw`${VAL}${FROM}(?:okraju|hran|edges|randern|kanten)\b`, "u");
const R_MID = /\b(?:uprostred\s+sirky|v\s+polovin\w*\s+sirky|v\s+(?:podeln\w*\s+)?ose(?:\s+ramene)?|na\s+ose\s+ramene|stred\w*\s+sirky|(?:in\s+the\s+middle|cent(?:er|re)d|central)\s+(?:of|on|in|across)\s+(?:the\s+)?width|(?:on|along)\s+the\s+(?:leg\s+)?cent(?:er|re)\s?line(?:\s+of\s+the\s+leg)?|mittig\s+(?:in|auf)\s+der\s+breite|auf\s+der\s+mittellinie(?:\s+des\s+schenkels)?)\b/u;

/** rozměry úhelníku ze zadání */
function angleOf(ft: string): { L: number; H: number; W: number } | null {
  if (!SHEET.test(ft) || !/\b(?:ohyb\w*|bend\w*|bieg\w*|biegeradius)\b/u.test(ft)) return null;
  const m = new RegExp(String.raw`(?<![Ø\d.,])(?<!Ø\s+)(${N})\s*(?:mm\s*)?[×x*]\s*(${N})(?:\s*(?:mm\s*)?[×x*]\s*(${N}))?`, "u").exec(ft);
  const w = new RegExp(String.raw`\b(?:sirk\w*|width|breite|dlouh\w*)\s*(?:plechu\s+|je\s+|of\s+|von\s+|=\s*|:\s*)?(${N})|(${N})\s*(?:mm\s+)?(?:wide|breit|sirok\w*)\b`, "u").exec(ft);
  const W = w ? (w[1] ?? w[2]) : m?.[3];
  return m && W !== undefined ? { L: num(m[1]), H: num(m[2]), W: num(W) } : null;
}

export function legHoles(t: string): GeomText {
  const ft = flat(t);
  const g = angleOf(ft);
  if (!g) return { text: t, notes: [] };
  // „v delším rameni dvě díry Ø9“ bez kót: čtečka změn by „delší … 9“ vzala jako „délka bude 9“ – rameno se pojmenuje polohou
  const same = { text: apply(t, [...ft.matchAll(LEG)].filter((m) => m[1] ?? m[2]).map((m) => ({ from: m.index, to: m.index + m[0].length, text: g.L === g.H ? "v rameni" : (g.L > g.H) === !!m[1] ? "na vodorovném rameni" : "na svislém rameni" }))), notes: [] as string[] };
  const notes: string[] = [];
  const legs = [...ft.matchAll(LEG)].map((m) => ({ m, at: m.index, end: m.index + m[0].length }));
  const holes = [...ft.matchAll(COUNT)].map((m) => ({ m, at: m.index }));
  if (!legs.length || legs.length !== holes.length) return same;
  const first = legs[0].at < holes[0].at;
  const starts = legs.map((l, i) => (first ? l.at : holes[i].at));
  const cuts: Cut[] = [];
  for (let i = 0; i < legs.length; i++) {
    const stop = ft.slice(starts[i]).search(/[.;](?=\s|$)/u);
    const to = Math.min(stop < 0 ? ft.length : starts[i] + stop, starts[i + 1] ?? ft.length);
    const [l, h] = [legs[i], holes[i]];
    if (l.end > to || h.at >= to || (first ? h.at < l.end : l.at < h.at)) return same;
    const m = l.m;
    const len = m[6] ?? m[7];
    const [big, small]: ("L" | "H")[] = g.L > g.H ? ["L", "H"] : ["H", "L"];
    const which: ("L" | "H")[] = m[3] ? ["H"] : m[4] ? ["L"] : m[5] ? ["L", "H"] : g.L === g.H ? [] : m[1] ? [big] : m[2] ? [small] : len !== undefined && eq(num(len), g.L) ? ["L"] : len !== undefined && eq(num(len), g.H) ? ["H"] : [];
    if (!which.length) return same;
    let rest = `${ft.slice(starts[i], l.at > starts[i] ? l.at : starts[i])} ${ft.slice(l.end, to)}`;
    const cnt = new RegExp(COUNT.source, "u").exec(rest);
    const take = (re: RegExp) => { const x = re.exec(rest); if (x) rest = rest.slice(0, x.index) + " " + rest.slice(x.index + x[0].length); return x; };
    if (!cnt) return same;
    const n = count(cnt);
    rest = rest.slice(0, cnt.index) + " " + rest.slice(cnt.index + cnt[0].length);
    const hole = take(new RegExp(String.raw`(?:Ø\s*|prumer\w*\s+)(${N})(?:\s*mm\b)?(?!\s*[×x*])|\b(m\d+(?:[×x]${N})?)\b|(?<![\d.,])(${N})\s*mm(?=\s+holes?\b)`, "u"));
    const end = take(R_END) ?? take(R_END2) ?? (which.join() === "H" ? take(R_TOP) : null);
    const corner = take(R_CORNER);
    const side = take(R_SIDE) ?? take(R_SIDE2);
    const pm = take(R_PITCH);
    const pitch = pm && num(pm[1] ?? pm[2]);
    const mid = take(R_MID);
    const all = !end && !corner && !side ? take(R_ALL) : null;
    if (!hole || nums(rest).length || (all && n !== 2) || (!!end || !!all) === !!corner || (pitch !== null && (mid || n !== 2))) return same;
    const vals = (x: RegExpExecArray | null) => (x ? nums(x[1] ?? x[2]) : []);
    for (const leg of which) {
      const len2 = g[leg];
      const along = corner ? vals(corner) : vals(end ?? all).map((v) => len2 - v);
      const s = vals(side ?? all);
      const across = s.length === 1 ? (n === 1 ? [] : [s[0], g.W - s[0]]) : s.length ? [] : pitch !== null ? [g.W / 2 - pitch / 2, g.W / 2 + pitch / 2] : mid ? [g.W / 2] : [];
      if (pitch !== null && s.length === 1 && !eq(g.W - 2 * s[0], pitch)) return same;
      if (along.length * across.length !== n || [...along.map((v) => [v, len2]), ...across.map((v) => [v, g.W])].some(([v, hi]) => v <= 0 || v >= hi) || (across.length === 2 && across[0] >= across[1])) return same;
      if (pitch !== null && !s.length) notes.push(tr("díry s roztečí {0} leží souměrně ke středu šířky (zadání to neuvádí)", f(pitch)));
      const tag = hole[2] ? hole[2].toUpperCase().replace("X", "×") : `Ø${(hole[1] ?? hole[3]).replace(".", ",")}`;
      // počátek dílu: volný konec vodorovného ramene (x = 0), svislé rameno od spodní plochy (z = 0); rovina ramene (x; y) / (y; z)
      const at = along.flatMap((a) => across.map((c) => (leg === "L" ? `(${f(g.L - a)}; ${f(c)})` : `(${f(c)}; ${f(a)})`)));
      cuts.push({ from: starts[i], to: starts[i], text: `${cuts.length ? ". " : ""}na ${leg === "L" ? "vodorovném" : "svislém"} rameni ${n}× ${hole[2] ? "závit" : "díra"} ${tag} skrz v ${at.join(", ")}` });
    }
    cuts.push({ from: starts[i], to, text: "" });
  }
  // všechny řádky na místo prvního úseku, původní úseky pryč
  const lines = cuts.filter((c) => c.text).map((c) => c.text).join("");
  const gone = cuts.filter((c) => !c.text);
  return { text: apply(t, gone.map((c, i) => ({ ...c, text: i ? "" : lines }))), notes: [...new Set(notes)] };
}

/** palce, cm a změny rozměru se nepřevádějí – poloha z nich by se počítala v jiné jednotce */
const SKIP = /\d\s*(?:cm|dm|m|in(?!\s+(?:the|der|dem|den|jede\w*|a|an|each|ein\w*)\b)|inch(?:es)?|palc\w*|zoll|″|")(?![\p{L}\d])|\b(?:zmen\w*|nahrad\w*|mist[oe]|change\w*|instead|replace\w*|ander\w*|statt)\b/u;
export function geomPhrases(t: string): GeomText {
  if (SKIP.test(flat(t))) return { text: t, notes: [] };
  const a = shaftEnds(t);
  const b = axisPositions(a.text);
  const c = legHoles(b.text);
  return { text: c.text, notes: [...a.notes, ...b.notes, ...c.notes] };
}
