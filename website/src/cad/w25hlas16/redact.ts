/**
 * Vlna 25 kolo 16 (stopa hlas, HL16-1 / HL16-2 / HL16-7): očištění VĚTY AGENTA nebo VĚTY ZADÁNÍ pro hlášení do fronty.
 *
 * Detektory R24 (`r24.suspect`, `kit.answer-claim`) a A21 (`handover.brief-mismatch`) potřebují pro páteční reprodukci
 * TVAR věty (slovesa, časy, zápory, „o polovinu“, čísla rozměrů) – ne osobní údaje. Proto se věta neposílá doslova ani se
 * nemaskuje celá na `* *`, ale:
 *
 *  * jména dílů a zakázek z této zakázky → `<name>` (předané volajícím: název dokumentu, zakázky),
 *  * odkazy (i s `#fragmentem`) → `<url>`, e-maily → `<email>`, `Bearer …`, JWT, `sb_…` a dlouhé tokeny → `<token>`,
 *  * firmy (Acme Corp, Firma s.r.o., Muster GmbH …) → `<company>`, osoby (Jan Novák, Herr Müller, Mr. Smith) → `<person>`,
 *  * telefony, čísla zakázek, výkresů a dílů (ABC-12345, Z2024A15), cesty a soubory → `#` / `<id>` / `<path>` / `<file.ext>`
 *    (společné `maskProse` z auto-report.ts),
 *  * osamocená polovina UTF-16 → U+FFFD (příjem v PostgreSQL by hlášení trvale odmítl – HL16-6).
 *
 * Výsledek vždy projde kontrolou tajemství příjmu (`parseCadIssue`) – věta s odkazem nebo tokenem už nikdy neshodí
 * kontrolu odpovědi (HL16-2).
 */
import { maskProse } from "../auto-report";

/** osamocené poloviny náhradního páru → U+FFFD (well-formed UTF-16) */
export function wellFormed(s: string): string {
  return s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD");
}

/** ořez po kódových bodech (nikdy nerozdělí náhradní pár); `…` na konci, když se řezalo */
export function cutCodePoints(s: string, n: number): string {
  const a = Array.from(wellFormed(s));
  return a.length > n ? `${a.slice(0, Math.max(0, n - 1)).join("")}…` : a.join("");
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** slova, která na začátku dvojice velkých písmen nejsou jméno (člen, zájmeno, začátek věty) */
const NOT_NAME = new Set(
  [
    // en
    "the", "a", "an", "this", "that", "these", "those", "i", "we", "you", "it", "our", "my", "your", "all", "every", "each", "checked", "verified", "passed", "job", "order", "drawing", "model", "part",
    // de
    "der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "ich", "wir", "sie", "er", "es", "mit", "im", "beim", "am", "zum", "zur", "alle", "sämtliche", "samtliche", "unser", "unsere", "mein", "meine", "auftrag", "zeichnung", "modell", "teil",
    // cs
    "já", "my", "ten", "ta", "to", "tento", "tato", "toto", "vše", "všechno", "výkres", "model", "díl", "zakázka", "zakázku", "deska", "desku",
  ].map((w) => w.toLowerCase()),
);
/** zkratky výkresu a stavu, které nejsou jméno ani firma */
const KEEP_UPPER = /^(?:STEP|STP|PDF|DXF|DWG|SVG|STL|IGES|MNCAD|CAD|HOTOVO|BLOKOVÁNO|BLOKOVANO|OK|ISO|DIN|ČSN|CSN|EN|R\d{1,2}|A\d{1,2}|K|POTVRZENÍ)$/u;

const COMPANY_SUFFIX = String.raw`(?:s\.\s?r\.\s?o\.|spol\.\s?s\s?r\.\s?o\.|a\.\s?s\.|v\.\s?o\.\s?s\.|GmbH|AG|KG|SE|Ltd|Limited|Inc|Corp|Corporation|LLC|plc|Co|S\.A\.|s\.p\.a\.)`;
const CAP = String.raw`\p{Lu}[\p{L}\p{M}&'’-]*`;
const COMPANY_RE = new RegExp(String.raw`(?:${CAP}[ \t]+){0,3}${CAP},?[ \t]+${COMPANY_SUFFIX}(?![\p{L}])`, "gu");
const TITLE_RE = new RegExp(String.raw`\b(?:Herrn?|Frau|Hr\.|Fr\.|pan|paní|pana|panu|panem|Mr\.?|Mrs\.?|Ms\.?|Dr\.?|Ing\.?|Mgr\.?|Bc\.?|Dipl\.-Ing\.?)[ \t]+${CAP}(?:[ \t]+${CAP})?`, "gu");
const PAIR_RE = new RegExp(String.raw`(?<![\p{L}\d])(${CAP})([ \t]+)(${CAP})(?![\p{L}\d])`, "gu");

const SECRET_RES: [RegExp, string][] = [
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]*/gi, "<url>"],
  [/\bwww\.[^\s"'<>]+/gi, "<url>"],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "<email>"],
  [/\bBearer[ \t]+\S+/gi, "<bearer-token>"],
  [/\beyJ[\w-]*(?:\.[\w-]*){0,2}/g, "<token>"],
  [/\bsb_[\w-]+/g, "<token>"],
  [/\b(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{20,}\b/g, "<token>"],
];

/** stejný vzor tajemství jako příjem (issue-report.ts / migrace normalize_report) – pojistka po všech náhradách */
const SENSITIVE = /\b(?:sb_secret_[\w-]+|Bearer[ \t]+[\w.-]{12,}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,})\b|https?:\/\/[^\s"'<>]+#[^\s"'<>]+/gi;

/** odstraní vše, co by příjem odmítl jako tajemství (odkaz s #, Bearer, JWT, sb_secret_) */
export function scrubSensitive(s: string): string {
  return s.replace(SENSITIVE, (m) => (/^https?:/i.test(m) ? "<url>" : "<token>"));
}

/**
 * Očištěná věta: tvar věty zůstane, osobní a obchodní údaje ne. `names` = jména dílů / zakázek / souborů této zakázky
 * (nahradí se `<name>` bez ohledu na velikost písmen). Délka nejvýš `max` kódových bodů.
 */
export function redactSentence(text: string, names: readonly string[] = [], max = 600): string {
  let s = wellFormed(text).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim();
  // 1) tajemství a odkazy dřív než cokoli jiného (odkaz s #fragmentem jinak shodí parseCadIssue)
  for (const [re, to] of SECRET_RES) s = s.replace(re, to);
  // 2) jména z této zakázky (díl, dokument, zakázka) – nejdelší první
  for (const n of [...new Set(names.map((x) => x.trim()).filter((x) => Array.from(x).length >= 2))].sort((a, b) => b.length - a.length)) {
    s = s.replace(new RegExp(`(?<![\\p{L}\\d])${esc(n)}(?![\\p{L}\\d])`, "giu"), "<name>");
  }
  // 3) firmy, tituly + jméno, dvojice slov s velkým písmenem (jméno a příjmení)
  s = s.replace(COMPANY_RE, "<company>");
  s = s.replace(TITLE_RE, "<person>");
  s = s.replace(PAIR_RE, (m, a: string, _sp: string, b: string) => {
    if (NOT_NAME.has(a.toLowerCase()) || KEEP_UPPER.test(a) || KEEP_UPPER.test(b) || /^\p{Lu}+$/u.test(b) || /^\p{Lu}+$/u.test(a)) return m;
    return "<person>";
  });
  // 4) označení dílu / výkresu / zakázky: písmena a aspoň 3 číslice v jednom slově (ABC-12345, Z2024A15, DWG-0042)
  s = s.replace(/[\p{L}\d]+(?:[-_/][\p{L}\d]+)*/gu, (w) => {
    const letters = w.match(/\p{L}/gu)?.length ?? 0;
    const digits = w.match(/\d/g)?.length ?? 0;
    return letters >= 1 && digits >= 3 && (/[-_/]/.test(w) || letters >= 2) ? "<id>" : w;
  });
  // 5) společné maskování volného textu (uvozovky, cesty, soubory, telefony, dlouhá čísla)
  s = maskProse(s);
  return cutCodePoints(scrubSensitive(s), max);
}
