/**
 * Vlna 25 kolo 16 (stopa hlas, HL16-1 / HL16-2 / HL16-7): věta agenta nebo zadání pro hlášení do fronty.
 *
 * Kolo 17b – ROZHODNUTÍ MAJITELE 19. 12. 2026: text hlášení zůstává tak, jak ho uživatel / agent napsal (jména, firmy,
 * adresy, označení dílů a výkresů i veškerý technický text beze změny). Maskují se JEN tajemství a přímé kontakty –
 * jedno jádro `redactSecrets` (w25mask17/redact-secrets.ts): tokeny, hesla, tajné části odkazu (?query, #fragment),
 * e-maily, telefony v jednoznačném tvaru a domovská složka uživatele. Navíc:
 *  * osamocená polovina UTF-16 → U+FFFD (příjem v PostgreSQL by hlášení trvale odmítl – HL16-6),
 *  * řídicí znaky → mezera, věta na jeden řádek, ořez po kódových bodech.
 *
 * Výsledek vždy projde kontrolou tajemství příjmu (`parseCadIssue`) – věta s odkazem nebo tokenem už nikdy neshodí
 * kontrolu odpovědi (HL16-2).
 */
import { redactSecrets } from "../w25mask17/redact-secrets";

/** osamocené poloviny náhradního páru → U+FFFD (well-formed UTF-16) */
export function wellFormed(s: string): string {
  return s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD");
}

/** ořez po kódových bodech (nikdy nerozdělí náhradní pár); `…` na konci, když se řezalo */
export function cutCodePoints(s: string, n: number): string {
  const a = Array.from(wellFormed(s));
  return a.length > n ? `${a.slice(0, Math.max(0, n - 1)).join("")}…` : a.join("");
}

/** stejný vzor tajemství jako příjem (issue-report.ts / migrace normalize_report) – pojistka po všech náhradách */
const SENSITIVE = /\b(?:sb_secret_[\w-]+|Bearer[ \t]+[\w.-]{12,}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,})\b|https?:\/\/[^\s"'<>]+#[^\s"'<>]+/gi;

/** odstraní vše, co by příjem odmítl jako tajemství (odkaz s #, Bearer, JWT, sb_secret_) */
export function scrubSensitive(s: string): string {
  return s.replace(SENSITIVE, (m) => (/^https?:/i.test(m) ? "<url>" : "<token>"));
}

/**
 * Věta pro hlášení: beze změny kromě tajemství a přímých kontaktů (`redactSecrets`). Délka nejvýš `max` kódových bodů.
 * `_names` (jména dílů / zakázky) se od kola 17b záměrně nepoužívá – označení dílů se nemaskují (rozhodnutí majitele);
 * parametr zůstává kvůli volajícím.
 */
export function redactSentence(text: string, _names: readonly string[] = [], max = 600): string {
  const s = wellFormed(text).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim();
  return cutCodePoints(scrubSensitive(redactSecrets(s)), max);
}
