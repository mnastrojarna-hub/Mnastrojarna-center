/**
 * Vlna 25 kolo 17b (mask, VER16-HL-A): osobní a obchodní údaje ve VOLNÉM TEXTU hlášení (věta agenta, zádrhel
 * `nahlásit "…"`, `mncad report "…"`, nástroj MCP `nahlasit`, ruční hlášení z formuláře) – jedno místo pro všechny cesty.
 * Volá ho `redactSentence` (w25hlas16/redact.ts) po odkazech, e-mailech a tokenech a před označeními dílů.
 *
 *  * e-maily → `<email>`,
 *  * adresy (ulice + číslo domu, PSČ + obec, „Hauptstraße 5“, „221B Baker Street“, „NW1 6XE“, „TX 78744“) → `<address>`,
 *  * telefony bez předvolby `+` (za slovem tel./Handy/z čísla…, nebo s úvodní nulou 089 …, 0161 …) → `#`,
 *  * IČ, IČO, DIČ, USt-IdNr., VAT, reg. no. + číslo → `#`,
 *  * firmy (s.r.o., a.s., GmbH, AG & Co. KG, OHG, Ltd., Inc., Corporation, „Schmidt & Söhne“) → `<company>`,
 *  * osoby: tituly (i řetězené „Herr Dipl.-Ing.“, „Doc. Ing. … CSc.“) + jméno a řady slov s velkým písmenem → `<person>`;
 *    slovo role na začátku řady („Zákazník Karel Svoboda“, „Kunde …“, „Customer …“) zůstane, stejně jako členy, zájmena,
 *    zkratky výkresu a technická podstatná jména němčiny (Bohrung, Welle, Gewinde …), aby tvar věty zůstal čitelný.
 *
 * Technické údaje (Ø20 H7, M8, Ra 3,2, 2× díra, 120 × 40 × 6, ±0,1) se nemění.
 */

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");

/** slova, která v řadě slov s velkým písmenem nejsou jméno (člen, zájmeno, začátek věty) */
const NOT_NAME = new Set(
  [
    // en
    "the", "a", "an", "this", "that", "these", "those", "i", "we", "you", "it", "our", "my", "your", "all", "every", "each", "checked", "verified", "passed", "job", "order", "drawing", "model", "part", "please", "see", "call",
    // de
    "der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "ich", "wir", "sie", "er", "es", "mit", "im", "beim", "am", "zum", "zur", "alle", "sämtliche", "samtliche", "unser", "unsere", "mein", "meine", "auftrag", "zeichnung", "modell", "teil", "bitte", "von", "für",
    // cs
    "já", "my", "ten", "ta", "to", "tento", "tato", "toto", "vše", "všechno", "výkres", "model", "díl", "zakázka", "zakázku", "deska", "desku", "prosím",
  ].map(fold),
);
/** technická podstatná jména a dny (němčina píše podstatná jména velkým písmenem – nejsou to jména osob) */
const TECH = new Set(
  [
    "bohrung", "welle", "gewinde", "fase", "tasche", "tiefe", "radius", "nut", "senkung", "platte", "kante", "flache", "hohe", "breite", "lange", "durchmesser", "loch", "ansicht", "schnitt", "bemassung", "mass", "toleranz", "passung", "rauheit", "werkstoff", "material", "stahl", "skizze", "korper", "achse", "ebene", "winkel", "abstand", "kreis", "linie", "bogen", "zahnrad", "feder", "baugruppe", "blatt", "rahmen", "schriftfeld", "stuckliste", "export", "flansch", "nabe", "rundung", "gehause", "halter", "hulse", "bolzen", "schraube", "mutter", "lieferung", "zeichnungsnummer", "rev", "revision",
    // cs a en (začátek věty, nadpis): díra 10, Hole 5 … nejsou ulice ani jméno
    "dira", "kapsa", "hloubka", "sirka", "vyska", "delka", "prumer", "polomer", "srazeni", "zaobleni", "zavit", "drazka", "otvor", "kvadr", "valec", "hridel", "priruba", "rozmer", "kota", "tolerance", "list", "pohled", "rez", "detail", "sestava", "skica", "plocha", "hrana", "osa", "rovina", "uhel", "ks", "kusu", "hmotnost", "drsnost", "pocet",
    "hole", "pocket", "depth", "width", "height", "length", "diameter", "chamfer", "fillet", "thread", "slot", "bore", "box", "cylinder", "plate", "shaft", "flange", "size", "dimension", "sheet", "view", "section", "assembly", "sketch", "face", "edge", "axis", "plane", "angle", "qty", "quantity", "weight", "step",
    "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonntag", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  ],
);
/** slovo role před jménem – zůstane, maskuje se jen jméno za ním */
const ROLE = new Set(
  [
    "zakaznik", "zakaznice", "zakaznika", "klient", "klientka", "kontakt", "dodavatel", "odberatel", "objednatel", "konstrukter", "technik", "mistr", "vedouci", "kolega", "kolegyne", "reditel", "obchodnik",
    "customer", "client", "contact", "supplier", "engineer", "manager", "colleague", "attention", "attn",
    "kunde", "kundin", "ansprechpartner", "ansprechpartnerin", "lieferant", "konstrukteur", "meister", "leiter", "kollege", "kollegin", "chef", "geschaftsfuhrer",
  ],
);
/** zkratky výkresu a stavu, které nejsou jméno ani firma */
const KEEP_UPPER = /^(?:STEP|STP|PDF|DXF|DWG|SVG|STL|IGES|MNCAD|CAD|HOTOVO|BLOKOVÁNO|BLOKOVANO|OK|ISO|DIN|ČSN|CSN|EN|R\d{1,2}|A\d{1,2}|K|POTVRZENÍ)$/u;

const CAP = String.raw`\p{Lu}[\p{L}\p{M}'’-]*`;
/** slovo s velkým a pak malým písmenem (ulice, obec) – ne M8, Ra, H7 */
const CAPL = String.raw`\p{Lu}\p{Ll}[\p{L}\p{M}'’-]*`;
const NB = String.raw`(?![\p{L}\d])`;

const COMPANY_SUFFIX = String.raw`(?:s\.\s?r\.\s?o\.|spol\.\s?s\s?r\.\s?o\.|a\.\s?s\.|v\.\s?o\.\s?s\.|k\.\s?s\.|z\.\s?s\.|GmbH|mbH|AG|KGaA|KG|OHG|GbR|UG|e\.\s?K\.|SE|Ltd|Limited|LLP|LLC|Inc|Corp|Corporation|plc|Pty|Co|S\.A\.|s\.p\.a\.|N\.V\.|B\.V\.|Oy|AB)`;
const COMPANY_RE = new RegExp(String.raw`(?:${CAP}[ \t]+(?:&[ \t]+)?){0,3}${CAP},?[ \t]+${COMPANY_SUFFIX}(?:[ \t]*&[ \t]*Co\.?(?:[ \t]+(?:KG|OHG))?)?(?![\p{L}])`, "gu");
/** „Schmidt & Söhne“, „Müller & Partner“ */
const AMP_COMPANY_RE = new RegExp(String.raw`${CAP}[ \t]*&[ \t]*(?:Söhne|Sohn|Partner|Partners|Sons|Co\.?|syn|synové|spol\.?)(?:[ \t]+(?:KG|OHG|GbR|Ltd|Inc|s\.\s?r\.\s?o\.))?${NB}`, "gu");

const TITLE = String.raw`(?:Dipl\.-Ing\.|Dipl\.-Kfm\.|Prof\.|Doc\.|MUDr\.|MVDr\.|JUDr\.|PhDr\.|RNDr\.|Ing\.|Mgr\.|Bc\.|Dr\.|Mr\.|Mrs\.|Ms\.|Herrn?|Frau|Hr\.|Fr\.|pan|paní|pana|panu|panem|paní|panu|Mr|Mrs|Ms|Dr|Ing|Mgr|Bc|Prof|Sir|Madam)`;
const TITLE_RE = new RegExp(String.raw`(?<![\p{L}])(?:${TITLE}[ \t]*)+${CAP}(?:[ \t]+${CAP}){0,2}(?:,?[ \t]+(?:CSc\.|DrSc\.|Ph\.\s?D\.|MBA|M\.Sc\.|B\.Sc\.|DiS\.))?`, "gu");

const ADDRESS_RES: RegExp[] = [
  // en: 221B Baker Street, 4120 Freidrich Lane
  new RegExp(String.raw`\b\d{1,5}[A-Z]?[ \t]+(?:${CAPL}[ \t]+){0,3}?(?:Street|St\.|Road|Rd\.|Avenue|Ave\.|Lane|Ln\.|Drive|Way|Boulevard|Blvd\.|Court|Ct\.|Place|Square|Terrace|Close)(?![\p{L}])`, "gu"),
  // de: Hauptstraße 5, Industriestr. 12a, Gartenweg 3
  new RegExp(String.raw`(?<![\p{L}])\p{Lu}[\p{L}-]*(?:straße|strasse|str\.|weg|gasse|platz|allee|ring|damm|ufer|chaussee)[ \t]*\d{1,5}[a-z]?${NB}`, "gu"),
  // cs: ulice Dlouhá 12, nám. Míru 3, třída Svobody 5
  new RegExp(String.raw`(?<=\b(?:ulice|ulici|ul\.|třída|třídě|tř\.|náměstí|nám\.|nábřeží)[ \t]+)(?:${CAPL}[ \t]+){0,2}${CAPL}(?:[ \t]+\d{1,5}[a-zA-Z]?(?:\/\d{1,5}[a-zA-Z]?)?)?`, "gu"),
  // PSČ + obec: 110 00 Praha 1, 568 02 Svitavy, 80331 München, D-70173 Stuttgart
  new RegExp(String.raw`(?<![\d.,])(?:[A-Z]-)?(?:\d{3}[ \t]\d{2}|\d{5})[ \t]+${CAPL}(?:[ \t]+(?:\d{1,2}(?![\d.,])|${CAPL}))?`, "gu"),
  // cs: Na Příkopě 15, Průmyslová 2473/8, Dlouhá 12 – za číslem domu čárka (ne desetinná: Ra 3,2)
  new RegExp(String.raw`(?<![\p{L}\d])(?:(?:Na|Pod|Nad|U|V|K|Za|Před)[ \t]+)?${CAPL}(?:[ \t]+${CAPL})?[ \t]+\d{1,5}[a-zA-Z]?(?:\/\d{1,5}[a-zA-Z]?)?(?=[ \t]*,(?!\d))`, "gu"),
  // GB PSČ: NW1 6XE, SW1A 1AA; US stát + ZIP: TX 78744
  /\b[A-Z]{1,2}\d[A-Z\d]?[ \t]\d[A-Z]{2}\b/g,
  /\b[A-Z]{2}[ \t]\d{5}(?:-\d{4})?\b/g,
];
/** obec hned za adresou: „<address>, Brno“, „<address>, London“ */
const CITY_AFTER = new RegExp(String.raw`<address>(?:,[ \t]*(?:<address>|${CAPL}(?:[ \t]+${CAPL})?))+`, "gu");

const PHONE_WORD = String.raw`(?:tel|tel\.|telefon|telefonu|telefonem|mobil|mobilu|mob\.|čísla|čísle|číslo|číslem|phone|mobile|cell|fax|handy|rufnummer|nummer)`;
const PHONE_KW_RE = new RegExp(String.raw`(?<![\p{L}])(${PHONE_WORD}[.:]?[ \t]*)(\+?\d[\d \t\/-]{6,}\d)(?![\d.,]\d)`, "giu");
/** číslo s úvodní nulou (089 12345678, 0161 496 0123, 0171 2345678) */
const PHONE_ZERO_RE = /(?<![\d.,×x])0\d{2,4}[ \t/-]\d{3,8}(?:[ \t/-]\d{2,6})*(?![\d.,]\d)/g;
const REG_ID_RE = new RegExp(String.raw`(?<![\p{L}])((?:IČO|IČ|DIČ|IČ DPH|VAT(?:[ \t]+no\.?)?|USt-IdNr\.?|UID|HRB|Steuernummer|St\.-Nr\.|(?:company[ \t]+)?reg\.?[ \t]*no\.?|registration[ \t]+no\.?)[ \t]*[:.]?[ \t]*)(?:[A-Z]{2}[ \t]?)?\d[\d \t]{4,}\d`, "giu");

/** úsek začíná technickým nebo běžným slovem (Tiefe 5, Díra 10, Hole 3) – není to adresa */
const tech = (m: string) => {
  const w = m.match(/\p{L}[\p{L}\p{M}]*/u)?.[0];
  return !!w && (TECH.has(fold(w)) || NOT_NAME.has(fold(w)));
};

/** řady slov s velkým písmenem → `<person>` (bez rolí, členů, zkratek a technických slov) */
function maskNameRuns(s: string): string {
  const RUN = new RegExp(String.raw`(?<![\p{L}\d<])${CAP}(?:[ \t]+${CAP})+(?![\p{L}\d>])`, "gu");
  return s.replace(RUN, (m: string) => {
    const words = m.split(/([ \t]+)/);
    const toks: { w: string; sp: string }[] = [];
    for (let i = 0; i < words.length; i += 2) toks.push({ w: words[i], sp: words[i + 1] ?? "" });
    const stop = (w: string, i: number) =>
      NOT_NAME.has(fold(w)) || TECH.has(fold(w)) || KEEP_UPPER.test(w) || /^\p{Lu}+$/u.test(w) || (i === 0 && ROLE.has(fold(w)));
    let out = "";
    let i = 0;
    while (i < toks.length) {
      if (stop(toks[i].w, i)) {
        out += toks[i].w + toks[i].sp;
        i++;
        continue;
      }
      let j = i;
      while (j < toks.length && !stop(toks[j].w, j)) j++;
      const n = j - i;
      if (n >= 2) out += `<person>${toks[j - 1].sp}`;
      else out += toks[i].w + toks[i].sp;
      i = j;
    }
    return out;
  });
}

/** osobní a obchodní údaje ve volném textu (bez odkazů a e-mailů – ty řeší `redactSentence` dřív) */
export function redactPersonal(text: string): string {
  let s = text;
  // 0) e-maily (redactSentence je nahradí už dřív; tady pro ruční formulář)
  s = s.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "<email>");
  // 1) identifikátory a telefony dřív, než je rozbijí jiné náhrady
  s = s.replace(REG_ID_RE, (_m, kw: string) => `${kw}#`);
  s = s.replace(PHONE_KW_RE, (m, kw: string, num: string) => (num.replace(/\D/g, "").length >= 8 ? `${kw}#` : m));
  s = s.replace(PHONE_ZERO_RE, (m) => (m.replace(/\D/g, "").length >= 8 ? "#" : m));
  // 2) adresy
  for (const re of ADDRESS_RES) s = s.replace(re, (m) => (tech(m) ? m : "<address>"));
  s = s.replace(CITY_AFTER, "<address>");
  // 3) firmy, tituly + jméno, řady jmen
  s = s.replace(COMPANY_RE, "<company>");
  s = s.replace(AMP_COMPANY_RE, "<company>");
  s = s.replace(TITLE_RE, "<person>");
  s = maskNameRuns(s);
  return s;
}
