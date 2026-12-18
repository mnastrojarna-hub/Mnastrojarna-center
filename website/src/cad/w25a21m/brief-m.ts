/**
 * Vlna 25 kolo 15 (A21, stopa a21m – nezávislé ověření kola 14, kap. 2): úprava textu zadání PŘED čtením údajů. Volá ji
 * `w25a21d/brief-normalize.ts` před úpravou kola 14 (w25a21k/brief-k.ts) – jedno místo pro všechny cesty (konzole, CLI,
 * agentní API, řádek JSON dokumentu). Doslovné zadání v deníku, zprávě a výpisech zůstává, jak ho napsal uživatel.
 * Kontrola tolerance (w25a21f/brief-tol.ts) čte uložení z téhož upraveného textu (`fitText`), takže třída za polohou
 * („… v 40; 25 H7“, „to 42 mm, H7“, „s tolerancí H7“) patří k průměru díry.
 *
 *  1) DRUHÁ ZMĚNA VE VĚTĚ BEZ SLOVESA: „Reduce the length by 10 mm and the width by 10 mm.“, „Die Länge um 10 mm und die
 *     Dicke um 2 mm verringern.“ – část se slovem rozměru a číslem, ale bez slovesa, dostane sloveso sousední části a stane se
 *     samostatnou větou (dřív se druhá změna ztratila: model se starou šířkou byl HOTOVO, správný BLOKOVÁNO).
 *  2) NÁHRADA DÍRY ZÁVITEM: „Díru Ø10 nahradit závitem M12“, „Bohrung durch Gewinde M12 ersetzen“, „Replace the Ø12 hole with
 *     an M14 thread“, „Místo otvoru Ø12 bude závit M14“, „Statt der Bohrung Ø12 ein Gewinde M14“ – díra v dřívějším textu se
 *     přepíše na závit (poloha, skrz / hloubka zůstávají) a věta náhrady se vyjme. Díra s Ø10 v modelu → NESHODA (závit chybí).
 *  3) TŘÍDA TOLERANCE MIMO PRŮMĚR: „díra Ø10 skrz v 40; 25 H7“, „na průměr 42 s tolerancí H7“, „to 42 mm, H7“, „fit H7“,
 *     „Passung H7“ – jediná taková třída ve větě s dírou se přesune za cílový průměr („Ø42 H7“).
 *  4) PRŮMĚR BEZ Ø: „na průměr 42“, „to a diameter of 42“, „auf Durchmesser 42“ → „na Ø42“; „open up the hole to 42 mm“,
 *     „Bohrung auf 38 mm aufbohren“ (věta s dírou a slovesem zvětšení průměru, bez Ø) → „to Ø42“.
 *  5) PŮVODNÍ HODNOTA V ZÁVORCE: „díra bude Ø42 H7 (původně Ø40)“, „becomes Ø38 (was Ø36)“, „neu Ø38 (vorher Ø36)“ →
 *     „změnit z Ø40 na Ø42 H7“.
 *  6) REVIZE S ŠIPKOU: „Länge 80 → 100, Breite bleibt, Dicke 12.“ – ve větě se šipkou / „bleibt / beze změny / unchanged“ je
 *     každá část „rozměr N“ změnou „rozměr = N“ (dřív se „Dicke 12“ ignorovala) a část „rozměr beze změny“ se vyjme.
 * Čisté funkce, idempotentní (upravený text už vzor nesplní).
 */
import { briefN } from "../w25a21n/brief-n";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/ø/g, "Ø");
const SENTS = /(?<=[.!?])\s+(?=\S)/u;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** slovesa změny rozměru (text bez diakritiky) */
const VERB = String.raw`navys\w*|zesil\w*|zeslab\w*|prodlouz\w*|zkrat\w*|zvets\w*|zmens\w*|rozsir\w*|zuz\w*|zvys\w*|sniz\w*|zten[cs]\w*|prohloub\w*|uprav\w*|zmen\w*|thicken\w*|lengthen\w*|shorten\w*|extend\w*|widen\w*|narrow\w*|enlarg\w*|increas\w*|reduc\w*|decreas\w*|rais\w*|lower\w*|deepen\w*|chang\w*|make|verstark\w*|verlanger\w*|verkurz\w*|vergross\w*|verklein\w*|verbreiter\w*|verschmaler\w*|verringer\w*|reduzier\w*|erhoh\w*|vertief\w*|ander\w*|machen`;
const VERB_RE = new RegExp(String.raw`(?<![\p{L}])(?:${VERB})(?![\p{L}])`, "u");
/** slovo rozměru (text bez diakritiky) */
const DIM_W = /(?<![\p{L}])(?:tloust\w*|vysk\w*|delk\w*|sirk\w*|hloubk\w*|prumer\w*|thickness|height|length|width|depth|diameter|dicke|hohe|lange|breite|tiefe|durchmesser)(?![\p{L}])/u;
const CONJ = /\s*,?\s+(?:a|and|und|sowie|i)\s+(?=\p{L})/u;

/** 1) část věty se slovem rozměru a číslem bez slovesa dostane sloveso sousední části („… and the width by 10 mm“) */
export function shareVerb(sentence: string): string {
  const tail = /[.!?]\s*$/.exec(sentence)?.[0] ?? "";
  const body = sentence.slice(0, sentence.length - tail.length);
  const parts = body.split(new RegExp(CONJ.source, "gu")).map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return sentence;
  const verbOf = (p: string) => VERB_RE.exec(fold(p));
  const bare = (p: string) => !verbOf(p) && DIM_W.test(fold(p)) && /(?<![\p{L}])(?:o|by|um)\s+\d/u.test(fold(p));
  if (!parts.some(bare) || !parts.some((p) => verbOf(p))) return sentence;
  const out = parts.map((p, i) => {
    if (!bare(p)) return p;
    // sloveso: předchozí část se slovesem (cs / en), jinak následující (de – sloveso na konci)
    const src = [...parts.slice(0, i)].reverse().find((x) => verbOf(x)) ?? parts.slice(i + 1).find((x) => verbOf(x));
    const m = src ? verbOf(src) : null;
    // původní tvar slovesa (s diakritikou): složený text má stejnou délku jako text v NFC (kromě ß)
    const v = src && m ? src.normalize("NFC").slice(m.index, m.index + m[0].length) : "";
    return v ? `${v} ${p}` : p;
  });
  return out.map((p) => p.replace(/^\p{Ll}/u, (c) => c.toUpperCase())).join(". ") + (tail || ".");
}

/* ───────────── 2) náhrada díry závitem ───────────── */

const TH = String.raw`M\s?(\d+(?:[.,]\d+)?(?:\s*[×x]\s*\d+(?:[.,]\d+)?)?)`;
const DIA = String.raw`[Ø⌀]\s*(\d+(?:[.,]\d+)?)`;
const HOLE = String.raw`d[ií]r[auyeě]|d[ií]rou|otvor\w*|vrt\w*|holes?|bores?|bohrung\w*|loch`;
const THREAD_W = String.raw`z[aá]vit\w*|thread\w*|gewinde\w*`;
/** věta náhrady díry závitem: [Ø staré díry | undefined, závit] */
function threadSwap(s: string): { d?: string; th: string } | null {
  const f = s.normalize("NFC");
  const th = new RegExp(String.raw`(?<![\p{L}])${TH}(?![\d])`, "u").exec(f);
  if (!th || !new RegExp(String.raw`(?<![\p{L}])(?:${HOLE})(?![\p{L}])`, "iu").test(f)) return null;
  const ff = fold(f);
  const swap = /(?<![\p{L}])(?:nahrad\w*|nahrazen\w*|vymen\w*|replac\w*|swap\w*|ersetz\w*|tausch\w*)(?![\p{L}])/u.test(ff)
    || new RegExp(String.raw`(?<![\p{L}])(?:misto|namisto|instead\s+of|rather\s+than|statt|anstatt|anstelle(?:\s+von)?)\s+(?:(?:the|der|die|des|einer?|a|an)\s+)?(?:[Ø⌀]\s*\d+(?:[.,]\d+)?\s+)?(?:${fold(HOLE)})`, "u").test(ff);
  if (!swap || !new RegExp(String.raw`(?<![\p{L}])(?:${THREAD_W})(?![\p{L}])`, "iu").test(f) && !/\bM\d/.test(f)) return null;
  // závit nesmí být „z M8 na M10“ (to je změna závitu – brief-k.ts)
  if (new RegExp(String.raw`${TH}[^.;]*?(?:na|to|auf)\s+${TH}`, "u").test(f)) return null;
  const d = new RegExp(DIA, "u").exec(f);
  return { ...(d ? { d: d[1] } : {}), th: th[1].replace(/\s+/g, "") };
}

/** díra dřívějšího textu → závit; věta náhrady se vyjme (jen v témže textu; jinak beze změny) */
export function holeToThread(text: string): string {
  const sents = text.split(SENTS);
  for (let i = 1; i < sents.length; i++) {
    const sw = threadSwap(sents[i]);
    if (!sw) continue;
    const before = sents.slice(0, i).join(" ");
    // díra, které se náhrada týká: Ø z věty, jinak jediný Ø díry dřívějšího textu
    const ds = [...new Set([...before.matchAll(new RegExp(DIA, "gu"))].map((m) => m[1]))];
    const d = sw.d ?? (ds.length === 1 ? ds[0] : undefined);
    if (!d || !ds.includes(d)) continue;
    const re = new RegExp(String.raw`[Ø⌀]\s*${esc(d)}(?![\d.,])`, "u");
    const head = sents.slice(0, i).map((s) => s);
    const k = head.findIndex((s) => re.test(s));
    head[k] = head[k].replace(re, `M${sw.th}`);
    return [...head, ...sents.slice(i + 1)].join(" ");
  }
  return text;
}

/* ───────────── 3)–5) průměr a třída tolerance ───────────── */

/** třída ISO 286 (bez A – formát listu A3/A4, M – závit, R – poloměr) */
const FIT = String.raw`(?:JS|CD|EF|FG|[BCDEFGHJKNPSTUVZ])(?:1[0-8]|[1-9])(?:\s*\/\s*(?:js|[a-hjknpstuvz])(?:1[0-8]|[1-9]))?|(?:js|[b-hjknpstuvz])(?:1[0-8]|[1-9])`;
const FIT_ADJ = new RegExp(String.raw`[Ø⌀]\s*\d+(?:[.,]\d+)?\s*(?:mm\s*)?(?:${FIT})(?![\p{L}\d])`, "u");
/** volná třída: se slovem tolerance / uložení, za čárkou / pomlčkou na konci části, za polohou */
const FLOAT = new RegExp(String.raw`(?:\s*(?:,|–|-|;)?\s*(?:(?:s|se|with|mit|in)\s+)?(?:toleranc[ií]\w*|tolerance|tol\.?|fit|passung|toleranz(?:klasse)?|uložení|ulozeni|lícování|licovani|iso\s*286)\s*:?\s*|\s*(?:,|–|-)\s*|\s+(?:s|with|mit)\s+)(${FIT})(?![\p{L}\d])(\s+fit)?`, "u");
const AFTER_POS = new RegExp(String.raw`(\d+(?:[.,]\d+)?\s*[;/]\s*\d+(?:[.,]\d+)?)\s+(${FIT})(?![\p{L}\d])`, "u");
const HOLE_RE = new RegExp(String.raw`(?<![\p{L}])(?:${HOLE})(?![\p{L}])`, "iu");

/** „na průměr 42“, „to a diameter of 42“, „auf Durchmesser 42“ → „na Ø42“; „open up the hole to 42 mm“ → „to Ø42“ */
function diaWords(s: string): string {
  let t = s.replace(/(?<![\p{L}])(na|to|auf|up\s+to)\s+(?:(?:a|einen?)\s+)?(?:průměr\w*|prumer\w*|diameter|dia\.?|durchmesser)\s*(?:of\s+|von\s+)?(\d+(?:[.,]\d+)?)\s*(?:mm)?/giu, "$1 Ø$2");
  t = t.replace(/(?<![\p{L}])(na|to|auf|up\s+to)\s+(\d+(?:[.,]\d+)?)\s*mm\s+(?:průměr\w*|prumer\w*|diameter|dia\.?|durchmesser)/giu, "$1 Ø$2");
  const f = fold(t);
  if (/[Ø⌀]/.test(t) || !HOLE_RE.test(t)) return t;
  if (!/(?<![\p{L}])(?:zvets\w*|rozsir\w*|rozvrt\w*|prevrt\w*|vystruz\w*|vyvrt\w*|open\w*|enlarg\w*|increas\w*|widen\w*|ream\w*|bor(?:e|ed|ing)\s+out|vergross\w*|aufbohr\w*|aufweit\w*|aufreib\w*|erweiter\w*|ausdreh\w*)(?![\p{L}])/u.test(f)) return t;
  if (/(?<![\p{L}])(?:posun\w*|move\w*|shift\w*|verschieb\w*|o|by|um)(?![\p{L}])/u.test(f.replace(/(?<![\p{L}])(?:na|to|auf)\s+\d.*$/u, ""))) return t;
  return t.replace(/(?<![\p{L}])(na|to|auf|up\s+to)\s+(\d+(?:[.,]\d+)?)\s*mm(?![\p{L}])/u, "$1 Ø$2");
}

/** „Ø42 H7 (původně Ø40)“ → „změnit z Ø40 na Ø42 H7“ */
const WAS = new RegExp(String.raw`(?:(?:bude|budou|ted|teď|nove|nově|becomes?|will\s+be|is\s+now|now|wird|neu|kunftig|künftig|ab\s+sofort)\s+)?([Ø⌀]\s*\d+(?:[.,]\d+)?(?:\s*(?:${FIT}))?)\s*\(\s*(?:původně|puvodne|dříve|drive|předtím|predtim|byl[aoy]?|bylo|was|previously|formerly|originally|old|alt|bisher|vorher|früher|fruher|ursprünglich|ursprunglich)\s*:?\s*([Ø⌀]\s*\d+(?:[.,]\d+)?)\s*\)`, "iu");

/** třída tolerance za cílový průměr věty */
function moveFit(s: string): string {
  if (!HOLE_RE.test(s) && !/[Ø⌀]/.test(s)) return s;
  // „… v 40; 25 H7“ – třída za polohou
  let t = s;
  let fit: string | null = null;
  const ap = AFTER_POS.exec(t);
  if (ap && !FIT_ADJ.test(t)) {
    fit = ap[2];
    t = t.slice(0, ap.index) + ap[1] + t.slice(ap.index + ap[0].length);
  } else {
    const fl = FLOAT.exec(t);
    if (!fl) return s;
    // jen jedna volná třída ve větě a žádná třída hned za průměrem
    const rest = t.slice(0, fl.index) + t.slice(fl.index + fl[0].length);
    if (FIT_ADJ.test(t) || FLOAT.test(rest)) return s;
    fit = fl[1];
    t = rest;
  }
  // cílový průměr: za „na / to / auf“, jinak poslední Ø, před kterým není „z / from / von / místo / statt / instead of“
  const ds = [...t.matchAll(/[Ø⌀]\s*\d+(?:[.,]\d+)?(?:\s*mm)?/gu)];
  if (!ds.length) return s;
  const pre = (i: number) => fold(t.slice(Math.max(0, i - 24), i));
  const target = ds.find((m) => /(?<![\p{L}])(?:na|to|auf|into)\s*$/u.test(pre(m.index!))) ?? [...ds].reverse().find((m) => !/(?<![\p{L}])(?:z|ze|from|von|misto|namisto|statt|anstatt|anstelle\s+von|instead\s+of|rather\s+than|puvodne|drive|was|bisher|vorher)\s*$/u.test(pre(m.index!)));
  if (!target) return s;
  const at = target.index! + target[0].replace(/\s*mm$/u, "").length;
  return `${t.slice(0, at)} ${fit}${t.slice(at)}`.replace(/\s+,/g, ",").replace(/\s{2,}/g, " ");
}

/* ───────────── 6) revize s šipkou ───────────── */

const ARROW = /→|->|=>/u;
const KEEP = /(?<![\p{L}])(?:bleibt|bleiben|unverandert|gleich|unchanged|stays|remains|same|as\s+before|beze?\s+zmen\w*|zustava|zustavaji|plati|nemeni\s+se|stejn\w*)(?![\p{L}])/u;
const DIM_NUM = /^(\s*(?:(?:the|die|der|das)\s+)?(?:tloušťk\w*|tloustk\w*|výšk\w*|vysk\w*|délk\w*|delk\w*|šířk\w*|sirk\w*|hloubk\w*|thickness|height|length|width|depth|dicke|höhe|hohe|länge|lange|breite|tiefe))\s*:?\s*(\d+(?:[.,]\d+)?)\s*(mm)?\s*$/iu;

/** „Länge 80 → 100, Breite bleibt, Dicke 12“ → „Länge 80 → 100. Dicke = 12“ */
export function revisionParts(sentence: string): string {
  const f = fold(sentence);
  if (!ARROW.test(sentence) && !KEEP.test(f)) return sentence;
  const tail = /[.!?]\s*$/.exec(sentence)?.[0] ?? "";
  const body = sentence.slice(0, sentence.length - tail.length);
  const parts = body.split(/\s*[,;]\s+/u);
  if (parts.length < 2) return sentence;
  const dimParts = parts.filter((p) => DIM_NUM.test(p) || (KEEP.test(fold(p)) && DIM_W.test(fold(p))) || ARROW.test(p));
  if (dimParts.length < 2) return sentence;
  const out: string[] = [];
  for (const p of parts) {
    const m = DIM_NUM.exec(p);
    if (m) out.push(`${m[1].trim()} = ${m[2]}`);
    else if (KEEP.test(fold(p)) && DIM_W.test(fold(p)) && !/\d/.test(p)) continue;
    else out.push(p);
  }
  return out.join(". ") + (tail || ".");
}

/* ───────────── celek ───────────── */

/** úprava věty (bez náhrady díry závitem – ta potřebuje celý text) */
function sentenceM(s: string): string {
  let t = revisionParts(s);
  t = t
    .split(SENTS)
    .map((x) => {
      let y = diaWords(x);
      const w = WAS.exec(y);
      if (w) y = `${y.slice(0, w.index)}změnit z ${w[2].replace(/\s+/g, "")} na ${w[1]}${y.slice(w.index + w[0].length)}`;
      return shareVerb(moveFit(y));
    })
    .join(" ");
  return t;
}

/** úprava textu zadání kola 15 (před úpravou kola 14) */
export function briefM(text: string): string {
  return holeToThread(text)
    .split(SENTS)
    .map(sentenceM)
    .join(" ");
}

/** text zadání pro kontrolu uložení (w25a21f/brief-tol.ts): třída tolerance u svého průměru */
export const fitText = (text: string): string => briefM(briefN(text, [], true)); // kolo 16b (a21n): obecný parser změn
