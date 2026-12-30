/**
 * Vlna 25 kolo 17b (mask) – ROZHODNUTÍ MAJITELE 19. 12. 2026: text hlášení zůstává tak, jak ho uživatel nebo agent
 * napsal. Jména, firmy, adresy, označení dílů a výkresů ani žádný technický text (materiály, normy, povrchové a tepelné
 * úpravy, tolerance, závity, GD&T, značení …) se NEMASKUJÍ – výkres sám osobní údaje neporušuje a MCAD vždy vytváří
 * nový STEP a nový výkres s hlavičkou podle zadavatele.
 *
 * NOVĚJŠÍ POKYN MAJITELE (vlna 28): hlášení nenese žádná data uživatele – jména dílů, prvků, souborů a údaje razítka
 * nahradí zástupcem `w28hlaseni/user-names.ts` až nad hotovým hlášením; pravidla zde platí dál pro volný text.
 *
 * Maskují se JEN tajemství a přímé kontakty:
 *  * tokeny a klíče (`Bearer …`, `sb_…`, `sk-…`, JWT `eyJ…`, dlouhé náhodné řetězce) → `<token>`,
 *  * hesla a klíče za slovem (`heslo: …`, `password=…`, `api_key: …`, `token=…`) → `<secret>`,
 *  * tajné části odkazu: přihlašovací údaje `user:pass@`, `?query` a `#fragment` (sdílecí kódy) → `<secret>`;
 *    adresa serveru a cesta zůstanou,
 *  * e-maily → `<email>`,
 *  * telefony v jednoznačném tvaru: `+420 603 123 456` (předvolba `+`) nebo číslo za slovem tel. / phone / Handy … → `<phone>`,
 *  * domovská složka uživatele: `/home/<user>`, `/Users/<user>`, `C:\Users\<user>` (zbytek cesty zůstane).
 *
 * Jedno místo pro všechny cesty hlášení (redactSentence → zádrhel `nahlásit "…"`, `mcad report`, MCP `nahlasit`,
 * `mcad report --input`, věta R24 / A21 / gate / pád; ruční formulář /cad/report).
 */

export type RedactSecretsOptions = {
  /**
   * `true` = `#fragment` odkazu nechat (ruční formulář: soukromý odkaz s `#` záměrně odmítne kontrola `parseCadIssue`, aby
   * ho člověk viděl a smazal sám). Přihlašovací údaje a `?query` se maskují i tak.
   */
  keepFragments?: boolean;
};

const URL_RE = /\b(?:[a-z][a-z0-9+.-]*:\/\/|www\.)[^\s"'<>]+/gi;
const TRAIL = /[.,;:!?)\]}»“”]+$/;

function redactUrl(raw: string, keepFragments: boolean): string {
  const tail = TRAIL.exec(raw)?.[0] ?? "";
  let u = tail ? raw.slice(0, -tail.length) : raw;
  // přihlašovací údaje před @ (https://user:heslo@server)
  u = u.replace(/^((?:[a-z][a-z0-9+.-]*:\/\/)?)[^/@?#\s]+@/i, "$1<secret>@");
  const hash = u.indexOf("#");
  let frag = "";
  if (hash >= 0) {
    const rest = u.slice(hash + 1);
    frag = keepFragments || !rest || rest.startsWith("<") ? u.slice(hash) : "#<secret>";
    u = u.slice(0, hash);
  }
  const q = u.indexOf("?");
  if (q >= 0 && u.slice(q + 1) && !u.slice(q + 1).startsWith("<")) u = `${u.slice(0, q)}?<secret>`;
  return u + frag + tail;
}

const TOKEN_RES: [RegExp, string][] = [
  [/\b(Bearer)[ \t]+(?!<)[^\s"'<>,;]+/gi, "$1 <token>"],
  [/\beyJ[\w-]+(?:\.[\w-]+){0,2}/g, "<token>"],
  [/\bsb_[\w-]+/g, "<token>"],
  [/\bsk-[\w-]{16,}/g, "<token>"],
  [/\b(?:gh[pousr]_|github_pat_|glpat-|xox[abprs]-)[\w-]{16,}/g, "<token>"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "<token>"],
];

/**
 * dlouhý náhodný řetězec = token: aspoň 20 znaků [A-Za-z0-9_-], obsahuje číslici, malé i velké písmeno a souvislý úsek
 * aspoň 14 písmen a číslic (X153CrMoV12-ISO-4957 má nejdelší úsek 11 – zůstane); nebo hex ≥ 32 znaků.
 */
const LONG_RE = /(?<![\w<-])[\w-]{20,}(?![\w>-])/g;
const isRandom = (w: string) =>
  (/\d/.test(w) && /[a-z]/.test(w) && /[A-Z]/.test(w) && (w.match(/[A-Za-z0-9]+/g) ?? []).some((r) => r.length >= 14)) || /^[0-9a-f]{32,}$/i.test(w);

/** heslo / klíč za slovem s dvojtečkou nebo rovnítkem */
const SECRET_KW = String.raw`(?:heslo|hesla|heslem|password|passwort|kennwort|passwd|pwd|api[_ -]?key|apikey|api[_ -]?token|access[_ -]?(?:key|token)|secret[_ -]?key|client[_ -]?secret|secret|token|klíč[_ -]?api)`;
const SECRET_EQ_RE = new RegExp(String.raw`(?<![\p{L}])(${SECRET_KW}[ \t]*[:=][ \t]*)(?!<)("[^"]*"|'[^']*'|[^\s,;]+)`, "giu");
/** „heslo Abc123!“, „password is x9!“ – bez dvojtečky jen hodnota s číslicí nebo znakem (ne „password reset failed“) */
const SECRET_SP_RE = /(?<![\p{L}])((?:heslo|password|passwort|kennwort)(?:[ \t]+(?:je|is|ist|lautet))?[ \t]+)(?!<)([^\s,;]+)/giu;

const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** +420 603 123 456, +44 (0)20 7946 0958, +49-89-1234567 (ne tolerance +0,1 ani 60+2 HRC) */
const PHONE_PLUS_RE = /(?<![\w.,+-])\+\d{1,3}(?:[ \t]?\(0\))?(?:[ \t/-]?\d){6,}(?![\d.,]\d)/g;
/** číslo za slovem tel. / phone / Handy … (aspoň 8 číslic – 777 888 999, 089 12345678) */
const PHONE_KW_RE = /(?<![\p{L}])((?:tel|telefon|telefonu|telefonem|mobil|mobilu|mob|phone|mobile|cell|fax|handy|rufnummer)\.?:?[ \t]*)(\+?\d[\d \t/()-]{5,}\d)(?![\d.,]\d)/giu;

const HOME_RES: [RegExp, string][] = [
  [/(\/(?:home|Users)\/)(?!<)[^\s/\\"'<>]+/g, "$1<user>"],
  [/(\b[A-Za-z]:[\\/](?:Users|Documents and Settings|Dokumente und Einstellungen)[\\/])(?!<)[^\s/\\"'<>]+/gi, "$1<user>"],
];

const digits = (s: string) => s.replace(/\D/g, "").length;

/** tajemství a přímé kontakty v textu hlášení; všechno ostatní zůstane beze změny (idempotentní) */
export function redactSecrets(text: string, opts: RedactSecretsOptions = {}): string {
  let s = text;
  s = s.replace(URL_RE, (m) => redactUrl(m, !!opts.keepFragments));
  for (const [re, to] of TOKEN_RES) s = s.replace(re, to);
  s = s.replace(SECRET_EQ_RE, (_m, kw: string) => `${kw}<secret>`);
  s = s.replace(SECRET_SP_RE, (m, kw: string, v: string) => (/[^\p{L}]/u.test(v.replace(/[.,;:!?)]+$/, "")) ? `${kw}<secret>${/[.,;:!?)]+$/.exec(v)?.[0] ?? ""}` : m));
  s = s.replace(LONG_RE, (m) => (isRandom(m) ? "<token>" : m));
  s = s.replace(EMAIL_RE, "<email>");
  s = s.replace(PHONE_KW_RE, (m, kw: string, num: string) => (digits(num) >= 8 ? `${kw}<phone>` : m));
  s = s.replace(PHONE_PLUS_RE, (m) => (digits(m) >= 9 ? "<phone>" : m));
  for (const [re, to] of HOME_RES) s = s.replace(re, to);
  return s;
}
