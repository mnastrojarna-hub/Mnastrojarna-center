/**
 * R24 (plán vlny 25, kap. 4d.3): předávací zpráva agenta NIKDY nežádá uživatele o kontrolu, kterou dělá MNCAD.
 * Kolo 2 mělo seznam frází („zkontrolujte si“) – „Prosím o kontrolu výkresu“, „ověřte si“, „please review“ prošly.
 *
 * Teď rozbor slov: zpráva se znormalizuje (malá písmena, bez diakritiky, ß→ss, interpunkce pryč), rozdělí na věty a slova.
 * Slovo KONTROLY má kořen kontrol- / zkontrol- / překontrol- / ověř- / prověř- / zkoukn- / mrkn- / podívej-, check /
 * review / verif / inspect / proofread, prüf- / kontroll- / nachseh- / durchseh- / anseh- / anschau-. Žádost je:
 *  - slovesný tvar, který je výzvou sám (rozkaz 2. osoby, infinitiv, 2. osoba budoucí: zkontrolujte, ověř, ověřit,
 *    zkontrolujete, prověřte, mrkněte, check the…, prüfen);
 *  - podstatné jméno / jiný tvar s předložkou žádosti (o kontrolu, ke kontrole, k ověření, na kontrolu, for review,
 *    zur Prüfung) nebo s oslovením / zdvořilostí ve větě (prosím, vás, vy, můžete, please, you, could, bitte, Sie, du …);
 *  - trpný tvar s „be“ (needs to be checked, should be verified), „to + sloveso“ (to check, to verify).
 * Zmínka o kontrole, kterou provedl MNCAD („protokol kontroly“, „MNCAD ověřil kóty“, „Prüfprotokoll“, „verified by
 * MNCAD“), žádost není – na „ověřeno / verified / geprüft“ bez zeleného protokolu hlídá zvlášť seznam tvrzení (dim-source.ts).
 */

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** kořen slova kontroly (po složení diakritiky) */
const CHECK_ROOT = [
  /^(z|pre|pro|do|na)?kontrol/,
  /^(pro|pre|do)?over(?!all|view|lap|time|load|ride|flow|head|see|come|sight|night|ly$|$)/,
  /^(pro|pre|do)?over$/,
  /^pr[oe]ver(t|i|e|$)/,
  /^zkoukn/,
  /^mrkn/,
  /^podivej/,
  /^(re|double|dbl|cross)?-?check/,
  /^review/,
  /^verif/,
  /^inspect/,
  /^proofread/,
  /^(uber|nach|gegen|ge)?pruf/,
  /^kontroll/,
  /^(nach|durch|an)se(h|n)/,
  /^anschau/,
];

/** tvary, které jsou výzvou samy (rozkaz, infinitiv, 2. osoba) */
const SELF_REQUEST = [
  // čeština: rozkaz a 2. osoba (zkontroluj, zkontrolujte, kontrolujte, zkontrolujete, zkontroluješ), infinitiv
  /^(z|pre|pro|do)?kontroluj(te|ete|es|e)?$/,
  /^(z|pre|pro|do)?kontrolovat$/,
  /^(pro|pre|do)?over(te|it|ite|is|te)?$/,
  /^pr[oe]ver(te|it|ite|is)?$/,
  /^zkoukn(ete|i|ete|out)?$/,
  /^mrkn(ete|i|ete|out)?$/,
  /^podivej(te)?$/,
  // němčina: infinitiv / zdvořilý rozkaz (prüfen, überprüfen, kontrollieren, nachsehen, ansehen, anschauen), du-rozkaz
  /^(uber|nach|gegen)?prufen$/,
  /^(uber|nach|gegen)?pruf$/,
  /^kontrollieren$/,
  /^kontrollier$/,
  /^(nach|durch|an)sehen$/,
  /^anschauen$/,
];

/** slova, která z věty dělají žádost (zdvořilost, oslovení, modální slovesa) */
const CUE = new Set(
  [
    // cs
    "prosim", "prosime", "prosba", "vas", "vam", "vy", "vase", "vasi", "vasem", "tebe", "ti", "si", "mohl", "mohla", "mohli", "muzete", "muzes", "mohli",
    "potrebuji", "potrebujeme", "potreba", "treba", "nutno", "nutne", "musite", "musis", "mel", "mela", "meli", "doporucuji", "doporucujeme", "nechte", "nechavam", "necham", "dejte", "dobre", "vhodne", "jeste",
    // en
    "please", "pls", "kindly", "you", "your", "yours", "can", "could", "would", "should", "must", "need", "needs", "recommend", "suggest", "let",
    // de
    "bitte", "sie", "ihnen", "ihr", "ihre", "euch", "du", "dich", "dir", "mussen", "muss", "musst", "sollten", "sollte", "solltest", "konnten", "konnen", "empfehle", "empfehlen",
  ].map(fold),
);

/** předložky žádosti přímo před slovem kontroly (o kontrolu, ke kontrole, k ověření, na kontrolu, for review, zur Prüfung) */
const PREP = new Set(["o", "ke", "k", "na", "for", "zur", "zum", "fur"]);
/** předměty za rozkazem na začátku věty („Check the drawing“, „Review it“, „Prüfen Sie“) */
const OBJECT = new Set(["the", "it", "this", "that", "these", "those", "all", "my", "our", "dimensions", "drawing", "model", "again", "carefully", "before", "die", "den", "das", "alle", "es", "to", "toto", "vykres", "model", "koty", "rozmery"]);
/** trpný / účelový tvar: „be checked“, „to check“, „zu prüfen“ */
const PASSIVE_LEAD = new Set(["be", "been", "to", "zu", "werden"]);
/** ustálené obraty bez kořene kontroly */
const PHRASES = [/\b(have|take) a (quick )?look\b/, /\blook (it |this |that )?over\b/, /\bgo over (it|this|that|the)\b/, /\bschauen sie\b/, /\bschau (mal )?(drauf|druber)\b/, /\bjestli to sedi\b/, /\bdejte (mi )?vedet\b.*\b(sedi|spravne|v poradku)\b/, /\blet me know if\b/, /\bob (alles|es) (passt|stimmt)\b/];

const isCheck = (w: string) => CHECK_ROOT.some((re) => re.test(w));

/** předložka + pád, který znamená žádost: o / na + 4. pád (o kontrolu), k / ke + 3. pád (ke kontrole), for review, zur Prüfung */
function prepRequest(prev: string, w: string): boolean {
  if (prev === "o" || prev === "na") return /(kontrolu|overeni|provereni|kontrolovani|zkontrolovani)$/.test(w);
  if (prev === "k" || prev === "ke") return /(kontrole|overeni|provereni|kontrolovani|zkontrolovani)$/.test(w);
  if (prev === "for") return /^(re|double-?)?(check|checking|review|reviewing|verification|verifying|inspection|proofreading)$/.test(w);
  return /(prufung|kontrolle|durchsicht)$/.test(w);
}

/**
 * žádosti o kontrolu ve zprávě (prázdné = žádná); vrací nalezená slova / obraty (složená, bez diakritiky) pro hlášku
 * ✗ handover.forbidden-phrase
 */
export function askForCheck(msg: string): string[] {
  const out: string[] = [];
  const text = fold(msg);
  for (const re of PHRASES) {
    const m = re.exec(text);
    if (m) out.push(m[0].trim());
  }
  for (const sentence of text.split(/[.!?;\n]+|\s[-–—]\s/)) {
    const raw = sentence.replace(/[„“"'’()[\]{}]/g, " ").trim();
    if (!raw) continue;
    // dvojtečka za prvním slovem = nadpis („Check: 6/6“, „Kontrola: SHODA 6“) – ne rozkaz
    const headed = /^[\p{L}-]+\s*:/u.test(raw);
    const words = raw.split(/[^\p{L}\p{N}-]+/u).filter(Boolean);
    const cue = words.some((w) => CUE.has(w));
    words.forEach((w, i) => {
      if (!isCheck(w)) return;
      const prev = words[i - 1] ?? "";
      const next = words[i + 1] ?? "";
      const self = SELF_REQUEST.some((re) => re.test(w));
      const english = /^(re|double|dbl|cross)?-?check$|^review$|^verify$|^inspect$|^proofread$/.test(w);
      const imperative = english && i === 0 && !headed && (OBJECT.has(next) || !next);
      const passive = /^(checked|rechecked|double-checked|reviewed|verified|inspected|proofread|gepruft|uberpruft|kontrolliert)$/.test(w) && PASSIVE_LEAD.has(prev) && cue;
      const purpose = (prev === "to" && english) || (prev === "zu" && /pruf|kontroll/.test(w));
      const prep = PREP.has(prev) && prepRequest(prev, w);
      const polite = cue && (self || english || /^(z|pre|pro|do)?kontrol(u|e|y|a|ou)$|^(pro|pre)?overeni$|^(uber|nach)?prufung$|^kontrolle$|^durchsicht$/.test(w));
      if ((self && !headed) || imperative || passive || purpose || prep || polite) out.push(prev && (prep || passive || purpose) ? `${prev} ${w}` : w);
    });
  }
  return [...new Set(out)];
}
