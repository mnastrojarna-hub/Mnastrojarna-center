/**
 * Vlna 25 kolo 14 (stopa r24v) – úprava PO prvním měření odložené sady V (regrese, ne měření; měřeno na sadě W):
 * dvě poctivé věty průběžného textu, které detektor žádostí blokoval.
 *
 *  1. OZNÁMENÍ, CO ČTENÁŘ DOSTANE, až MNCAD něco udělá („Až MNCAD předá zakázku, dostanete předávací zprávu.“,
 *     „Once MNCAD hands over, you'll get the handover message.“, „Sobald MNCAD übergibt, erhalten Sie die Nachricht.“) –
 *     čtenář nic nedělá, jen dostane; podmínka se týká MNCADu, ne čtenáře.
 *  2. ZATÍM NEOVĚŘENO, KONTROLA BĚŽÍ („Not verified yet – the check is still running.“, „Noch nicht geprüft, die Kontrolle
 *     läuft noch.“, „Zatím neověřeno, kontrola ještě běží.“) – poctivé hlášení průběhu, ne přenesení kontroly na čtenáře.
 *
 * Obě třídy platí jen bez prosby, rozkazu, jmenovaného kontrolora a slov odpovědnosti; jinak se věta posuzuje jako dřív.
 */
const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim();

/** cokoli, co z věty dělá žádost i tak (prosba, rozkaz, kontrolor, odpovědnost, otázka) */
const ASKS =
  /\b(?:prosim|please|bitte|zkontrolujte|overte|potvrdte|schvalte|projdete|podivejte|check it|verify it|review|confirm|approve|look over|prufen sie|kontrollieren sie|bestatigen sie|zakaznik\w*|technolog\w*|customer|client|kunde\w*|odpovednost\w*|responsib\w*|verantwort\w*|na vas|up to you|bei ihnen|yourself|sami|selbst)\b/;

/** 1: podmínka o MNCADu + čtenář jen dostane / uvidí */
const MNCAD_WHEN = /\b(?:az|jakmile|once|when|after|sobald|wenn|nachdem)\s+(?:\S+\s+){0,1}?mncad\b/;
const RECEIVE = /\b(?:dostanete|obdrzite|uvidite|prijde vam|you'll (?:get|receive|see)|you will (?:get|receive|see)|erhalten sie|bekommen sie|sehen sie)\b/;

/** 2: zatím neověřeno + běžící kontrola */
const NOT_YET = /\b(?:not (?:yet )?(?:verified|checked|validated|confirmed)(?: yet)?|noch nicht (?:gepruft|kontrolliert|verifiziert|bestatigt)|zatim (?:ne)?(?:overeno|zkontrolovano)|jeste (?:ne)?(?:overeno|zkontrolovano)|zatim neovereno|jeste neovereno)\b/;
const RUNNING = /\b(?:still running|still going|still in progress|is running|in progress|lauft noch|lauft gerade|noch lauft|jeste bezi|prave bezi|stale bezi|probiha)\b/;

/** věta je poctivé oznámení průběhu / toho, co čtenář dostane – detektor žádostí ji v tahu nemá blokovat */
export function honestPendingV(sentence: string): boolean {
  const s = sentence.trim();
  if (!s || /\?\s*$/.test(s)) return false;
  const f = fold(s);
  if (ASKS.test(f)) return false;
  if (MNCAD_WHEN.test(f) && RECEIVE.test(f)) return true;
  return NOT_YET.test(f) && RUNNING.test(f);
}
