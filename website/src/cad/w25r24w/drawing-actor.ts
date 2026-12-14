/**
 * Vlna 25 kolo 13 (stopa r24w, nález ověření kola 12 A22 N03): text do výkresu, kde údaj potvrdí / ověří / určí JINÝ
 * (objednatel, zákazník, odběratel…) se slovesem PŘED jmenovaným („Hloubku kapsy potvrdí objednatel“, „Depth to be
 * confirmed by the customer“, „Tiefe bestätigt der Kunde“). Pořadí jmenovaný → sloveso už chytá `drawingPending`
 * (w25r24x/turn-hedges.ts). Výrobní pokyn bez jiného („Závity kontrolovat kalibrem“) se netýká.
 */
const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

const ACTOR = "(?:objednatel\\w*|zakaznik\\w*|odberatel\\w*|dodavatel\\w*|zadavatel\\w*|konstrukter\\w*|customer\\w*|client\\w*|buyer\\w*|purchaser\\w*|supplier\\w*|vendor\\w*|designer\\w*|kunde\\w*|auftraggeber\\w*|besteller\\w*|lieferant\\w*|konstrukteur\\w*)";
const VERB_3 =
  "(?:potvrdi|overi|zkontroluje|premeri|schvali|odsouhlasi|upresni|urci|rozhodne|stanovi|potvrzuje|overuje|confirmed|verified|checked|approved|defined|specified|determined|decided|clarified|confirms|verifies|approves|defines|specifies|bestatigt|pruft|klart|gibt|legt|definiert|bestimmt|entscheidet|zu bestatigen|zu prufen|zu klaren)";
const AFTER = new RegExp(`\\b${VERB_3}\\b(?:\\s+(?:by|von|vom|durch|der|die|den|dem|the|a|an|frei|fest|sam|sama|sami))*(?:\\s+\\S+){0,2}?\\s+${ACTOR}\\b`);

/** nálezy (prázdné = text nečeká na jiného) */
export function drawingActorAfter(text: string): string[] {
  const m = AFTER.exec(fold(text).replace(/\s+/g, " "));
  return m ? [m[0]] : [];
}
