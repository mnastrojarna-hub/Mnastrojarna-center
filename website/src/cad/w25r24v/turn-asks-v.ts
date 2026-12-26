/**
 * Vlna 25 kolo 14 (stopa r24v, nález ověření kola 13 R24 bod 1 – žádosti 40/42): dvě třídy žádosti v průběžném textu tahu,
 * které detektor (w25r24y/agent-requests.ts) propouštěl.
 *
 *  1. ŽÁDOST O PODKLAD K POROVNÁNÍ („Send me the original drawing so I can compare.“, „Pošlete mi předlohu, ať to porovnám.“,
 *     „Schicken Sie mir die Vorlage zum Vergleich.“) – agent přenáší ověření na podklad od uživatele místo `mncad predloha`;
 *  2. OTÁZKA NA SPRÁVNOST VÝSLEDKU („Is that OK or should I redo it?“, „Je to takhle dobře, nebo to mám předělat?“,
 *     „Passt das so oder soll ich es ändern?“) – posouzení výsledku přenesené na uživatele. Otázka na chybějící kótu
 *     („má být 10 nebo 12 mm?“, R23) sem nepatří – nemá slovo správnosti ani přepracování.
 */
const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim();

/** rozkaz „pošlete / send / schicken“ s adresátem agentem (mi / me / mir / nám / us / uns) a podkladem */
const SEND_ME =
  /\b(?:posl(?:ete|i)|zasl(?:ete|i)|dejte|dej|nahrajte|predejte|send|give|share|forward|upload|provide|schick(?:en sie|e)?|send(?:en sie|e)|geben sie|gib|lade(?:n sie)?)\s+(?:prosim\s+|please\s+|bitte\s+)?(?:mi|me|mir|nam|us|uns)\b/;
/** podklad k porovnání */
const SOURCE = /\b(?:original\w*|predloh\w*|vykres\w*|zadani|vzor\w*|reference|drawing|sample|template|spec\w*|vorlage|zeichnung|muster|originalzeichnung)\b/;
/** účel: porovnat / zkontrolovat */
const COMPARE = /\b(?:porovn\w*|zkontrol\w*|over\w*|srovn\w*|compar\w*|check\w*|verif\w*|cross-check\w*|vergleich\w*|prufe\w*|abgleich\w*|kontrollier\w*)\b/;

/** otázka „je to dobře / OK / správně …?“ s alternativou přepracování nebo bez ní */
const RIGHT_Q = /\b(?:is|was)\s+(?:that|this|it)\s+(?:\w+\s+)?(?:ok|okay|right|correct|acceptable|fine|good|alright)\b|\b(?:je|bylo)\s+to\s+(?:\w+\s+)?(?:dobre|ok|v poradku|spravne|takhle dobre|tak dobre)\b|\b(?:ist|war|passt)\s+(?:das|es)\s+(?:\w+\s+)?(?:ok|okay|richtig|korrekt|in ordnung|gut|so)\b/;
const REDO = /\b(?:or|nebo|oder)\s+(?:should|shall|do you want|mam|mame|soll|sollen)\s+(?:i\s+|we\s+|ich\s+|wir\s+|to\s+|es\s+|ho\s+)?(?:\w+\s+)?(?:redo|change|fix|adjust|rework|predel\w*|zmen\w*|uprav\w*|oprav\w*|andern|neu machen|anpassen|korrigieren|uberarbeiten)\b/;

/** nálezy obou tříd ve větě (prázdné = nic) */
export function askExtraV(sentence: string): string[] {
  const f = fold(sentence);
  if (!f) return [];
  const out: string[] = [];
  const m = SEND_ME.exec(f);
  if (m && SOURCE.test(f.slice(m.index)) && COMPARE.test(f)) out.push(m[0]);
  if (/\?\s*$/.test(sentence.trim())) {
    const r = REDO.exec(f);
    if (r) out.push(r[0]);
    else {
      const q = RIGHT_Q.exec(f);
      if (q) out.push(q[0]);
    }
  }
  return out;
}
